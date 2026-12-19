import { test } from "node:test";
import assert from "node:assert/strict";
import { Session, clock, listDrafts } from "./session.ts";
import { openMedia } from "./media.ts";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
test("session times ignore pauses, clamp early exclusions and keep prior checkpoints", () => {
  const s = new Session("a", 1);
  s.resume(500);
  s.add("Exclude", 1500);
  const early = s.snapshot(1500);
  s.pause(2500);
  s.add("Marker", 50000);
  s.resume(60000);
  s.add("Split", 70000);
  s.add("Exclude", 71000);
  assert.deepEqual(early.notes, [{ kind: "Exclude", from: 0, at: 1000 }]);
  assert.deepEqual(s.notes.slice(1), [
    { kind: "Marker", at: 2000 },
    { kind: "Split", at: 12000 },
    { kind: "Exclude", from: 3000, at: 13000 },
  ]);
  s.notes.pop();
  assert.equal(s.notes.length, 3);
  assert.equal(clock(s.time(71000)), "00:00:13");
});
test("permission denial releases the display track", async () => {
  let stopped = false;
  navigator.mediaDevices = {
    getDisplayMedia: async () => ({
      getTracks: () => [
        {
          stop() {
            stopped = true;
          },
        },
      ],
      getVideoTracks: () => [{}],
      getAudioTracks: () => [],
    }),
    getUserMedia: async () => {
      throw new DOMException("Denied", "NotAllowedError");
    },
  };
  await assert.rejects(openMedia({ camera: false, mic: true, audio: false }), {
    name: "NotAllowedError",
  });
  assert.equal(stopped, true);
});
test("picker cancellation does not open the microphone", async () => {
  let mic = false;
  navigator.mediaDevices = {
    getDisplayMedia: async () => {
      throw Error("cancelled");
    },
    getUserMedia: async () => {
      mic = true;
    },
  };
  await assert.rejects(
    openMedia({ camera: false, mic: true, audio: false }),
    /cancelled/,
  );
  assert.equal(mic, false);
});
const writer = await readFile(
  new URL("./public/recording-writer.js", import.meta.url),
  "utf8",
);
async function simulate(limit) {
  let output = "",
    closed = false,
    metadata;
  const ack = [];
  const file = {
    write(bytes, { at }) {
      assert.equal(at, output.length);
      output += new TextDecoder().decode(bytes);
      return Math.min(limit, bytes.length);
    },
    flush() {},
    close() {
      closed = true;
    },
    truncate(n) {
      output = output.slice(0, n);
    },
  };
  const dir = {
    getFileHandle: async () => ({
      createSyncAccessHandle: async () => file,
      createWritable: async () => ({
        write: async (text) => (metadata = JSON.parse(text)),
        close() {},
      }),
    }),
  };
  const self = { postMessage: (message) => ack.push(message) };
  const ctx = vm.createContext({
    self,
    navigator: {
      storage: {
        getDirectory: async () => ({ getDirectoryHandle: async () => dir }),
      },
    },
  });
  vm.runInContext(writer, ctx);
  for (const blob of [new Blob(["abc"]), new Blob(["defg"]), null])
    self.onmessage({
      data: { id: "x", session: { id: "x" }, blob, finish: !blob },
    });
  await vm.runInContext("queue", ctx);
  return { output, closed, metadata, ack };
}
test("ordered chunks flush before final acknowledgement", async () => {
  const r = await simulate(100);
  assert.equal(r.output, "abcdefg");
  assert.ok(r.closed && r.metadata.complete && r.ack.at(-1).finish);
  assert.equal(r.metadata.bytes, 7);
});
test("short write retains previous footage and incomplete checkpoint", async () => {
  const r = await simulate(3);
  assert.equal(r.output, "abc");
  assert.ok(r.closed && !r.metadata.complete);
  assert.match(r.ack.at(-1).error, /Storage full/);
});
test("recording without a checkpoint remains discoverable", async () => {
  navigator.storage = {
    getDirectory: async () => ({
      getDirectoryHandle: async () => ({
        keys: async function* () {
          yield "x.webm";
        },
        getFileHandle: async (name) => {
          if (name.endsWith("json")) throw Error();
          return { getFile: async () => ({ size: 10, lastModified: 123 }) };
        },
      }),
    }),
  };
  assert.deepEqual(await listDrafts(), [
    { id: "x", bytes: 10, elapsed: 0, started: 123, notes: [] },
  ]);
});

test("countdown waits three seconds, handles late ticks and cancels cleanly", async (t) => {
  const { countdown } = await import("./countdown.ts");
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
  globalThis.window = globalThis;
  t.after(() => {
    delete globalThis.window;
  });
  const values = [];
  const pending = countdown(new AbortController().signal, (n) =>
    values.push(n),
  );
  t.mock.timers.tick(1500);
  t.mock.timers.tick(1499);
  assert.deepEqual(values, [3, 2, 1]);
  assert.equal(
    await Promise.race([pending, Promise.resolve("waiting")]),
    "waiting",
  );
  t.mock.timers.tick(1);
  assert.equal(await pending, true);
  const controller = new AbortController();
  const cancelled = countdown(controller.signal, (n) => values.push(n));
  controller.abort();
  t.mock.timers.tick(3000);
  assert.equal(await cancelled, false);
  assert.deepEqual(values, [3, 2, 1, 3]);
});
