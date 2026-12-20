import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  rm,
  writeFile,
  readFile,
  copyFile,
  mkdir,
  stat,
} from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { worker, request } from "./sessions.mjs";
import { screenshot, dimensions, recording, address } from "./browser.mjs";
import { edit, edits, timestamp } from "./media.mjs";
import { bundle, original } from "../../packages/editor/timeline.ts";
async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), "capkit-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
function fixture(path, audio = false) {
  const res = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "testsrc2=size=160x90:rate=10:duration=3",
      ...(audio ? ["-f", "lavfi", "-i", "sine=frequency=400:duration=3"] : []),
      "-c:v",
      "libvpx-vp9",
      "-deadline",
      "realtime",
      path,
    ],
    { stdio: "inherit" },
  );
  assert.equal(res.status, 0);
}
test("timestamps, cuts, dimensions and invalid input", () => {
  assert.equal(timestamp("01:02.25"), 62250000);
  assert.deepEqual(dimensions("390x844"), { width: 390, height: 844 });
  assert.throws(() => address("file:///private"));
  assert.throws(() => dimensions("0x90"));
  assert.throws(() => edits(original(3e6), "cut", { remove: "0-2,1-3" }));
  assert.throws(() => edits(original(3e6), "trim", { from: "3", to: "1" }));
});
test("capture forwards the correct options and refuses to overwrite", async (t) => {
  const dir = await workspace(t);
  const seen = [];
  const capture = async ({ path, ...opts }) => {
    seen.push(opts);
    const data = Buffer.alloc(24);
    data.writeUInt32BE(300, 16);
    data.writeUInt32BE(200, 20);
    await writeFile(path, data);
    return data;
  };
  const page = {
    screenshot: capture,
    locator: (selector) => {
      assert.equal(selector, "main");
      return { screenshot: capture };
    },
  };
  const out = join(dir, "first.png");
  await screenshot(page, { output: out, "full-page": true });
  await screenshot(page, { output: join(dir, "second.png"), element: "main" });
  await screenshot(page, {
    output: join(dir, "third.png"),
    region: "3,4,100,80",
  });
  assert.equal(seen[0].fullPage, true);
  assert.deepEqual(seen[2].clip, { x: 3, y: 4, width: 100, height: 80 });
  await assert.rejects(screenshot(page, { output: out }), { code: "EEXIST" });
});
test("paused session skips wall time and joins two real WebM segments", async (t) => {
  const dir = await workspace(t),
    file = join(dir, "fixture.webm");
  fixture(file);
  let now = 100;
  const page = {
    screencast: {
      start: ({ path }) => copyFile(file, path),
      stop: async () => {},
    },
  };
  const execute = recording(page, dir, { width: 160, height: 90 }, () => now);
  await execute({ action: "start" });
  now += 3000;
  await execute({ action: "pause" });
  now += 9000;
  await execute({ action: "resume" });
  await execute({ action: "marker", arg: "join" });
  now += 3000;
  const out = await execute({
    action: "stop",
    opts: { output: join(dir, "result.webm") },
  });
  assert.equal(out.markers[0].atMs, 3000);
  assert.equal(out.durationMs, 6000);
});
test("portable project export and trim retain audio and untouched original", async (t) => {
  const dir = await workspace(t),
    file = join(dir, "source.webm");
  fixture(file, true);
  const originalBytes = await readFile(file);
  const project = {
    version: 1,
    name: "source",
    duration: 3e6,
    markers: [],
    mime: "video/webm",
    ranges: [
      { start: 0, end: 1e6 },
      { start: 2e6, end: 3e6 },
    ],
  };
  const path = join(dir, "demo.capkit");
  await writeFile(
    path,
    new Uint8Array(
      await bundle(project, new Blob([originalBytes])).arrayBuffer(),
    ),
  );
  const result = await edit(path, "export", {
    output: join(dir, "output.mp4"),
  });
  assert.ok(result.audio && Math.abs(result.durationMs - 2000) < 100);
  const trim = await edit(path, "trim", {
    from: "0.5",
    to: "1.5",
    output: join(dir, "trim.webm"),
  });
  assert.ok(trim.audio && Math.abs(trim.durationMs - 1000) < 100);
  assert.deepEqual(await readFile(file), originalBytes);
});
test("session mailbox supports separate requests and cleans up when idle", async () => {
  const id = randomUUID(),
    session = "test-" + id,
    opts = { session };
  const dir = join(
    tmpdir(),
    "capkit-" + (process.getuid?.() ?? "user"),
    session,
  );
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(
    join(dir, "start"),
    JSON.stringify({ id, action: "start", opts }),
  );
  let closed = false;
  const fake = async () => ({
    browser: {
      close: async () => {
        closed = true;
      },
      isConnected: () => true,
    },
    page: { screencast: { start: async () => {}, stop: async () => {} } },
  });
  const ended = worker(session, id, fake, 500);
  const reply = join(dir, id + ".reply");
  for (let i = 0; i < 100; i++) {
    try {
      await stat(reply);
      break;
    } catch {
      await wait(10);
    }
  }
  await rm(reply);
  assert.equal((await request({ action: "pause", opts })).state, "paused");
  assert.equal((await request({ action: "resume", opts })).state, "recording");
  await ended;
  assert.ok(closed);
  await assert.rejects(stat(dir), { code: "ENOENT" });
});
test("target-size encoding verifies file bytes and preserves input on failure", async (t) => {
  const dir = await workspace(t),
    file = join(dir, "sample.webm");
  fixture(file, true);
  const before = await readFile(file);
  for (const type of ["mp4", "webm", "mov"]) {
    const result = await edit(file, "export", {
      "target-size": "120KB",
      preset: "small",
      output: join(dir, "limited." + type),
    });
    assert.ok(result.bytes <= 120000 && result.audio);
    assert.equal(result.width, 160);
    if (type === "mov") {
      const bytes = await readFile(join(dir, "limited.mov"));
      assert.equal(bytes.toString("ascii", 4, 12), "ftypqt  ");
    }
  }
  const path = join(dir, "impossible.mp4");
  await assert.rejects(
    edit(file, "export", { "target-size": "1KB", output: path }),
    /too small/,
  );
  await assert.rejects(stat(path), { code: "ENOENT" });
  assert.deepEqual(await readFile(file), before);
});
