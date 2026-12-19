import { test } from "node:test";
import assert from "node:assert/strict";
import { dimensions, budget, estimate, profiles, encoding } from "./quality.ts";
import { identical, verifiedSave } from "./files.ts";
import { expired, lowSpace } from "../../apps/extension/storage-policy.ts";
import { targetBytes } from "../../apps/cli/encode.mjs";
test("preserve desktop and portrait proportions without scaling small sources up", () => {
  assert.deepEqual(dimensions(3840, 2160, 1080), { width: 1920, height: 1080 });
  assert.deepEqual(dimensions(1080, 1920, 720), { width: 720, height: 1280 });
  assert.deepEqual(dimensions(640, 480, 1080), { width: 640, height: 480 });
  assert.deepEqual(dimensions(3440, 1440, 0), { width: 3440, height: 1440 });
});
test("estimate includes audio and budget reserves muxing overhead", () => {
  assert.equal(estimate(profiles.Balanced, 60), 19.47);
  assert.equal(targetBytes("0.5MB"), 500000);
  assert.ok(budget(25e6, 120, 96) < (25e6 * 8) / 120000 - 96);
  assert.throws(() => budget(1e6, 900, 96));
  assert.throws(() => targetBytes("-5MB"));
});
test("encoding checks available codecs and falls back without forcing VP9", () => {
  globalThis.MediaRecorder = {
    isTypeSupported: (m) => m.startsWith("video/webm;codecs=vp8"),
  };
  assert.equal(
    encoding(profiles.Tiny, "video/webm").mimeType,
    "video/webm;codecs=vp8,opus",
  );
  assert.equal(
    encoding(profiles.Tiny, "video/webm", false).audioBitsPerSecond,
    undefined,
  );
  assert.throws(() => encoding(profiles.Tiny, "video/mp4"));
});
test("retention never removes partial, recent or disabled recordings", () => {
  const day = 86400000,
    d = { complete: true, started: day, elapsed: 5000 };
  assert.equal(expired(d, 0, 100 * day), false);
  assert.equal(expired({ ...d, complete: false }, 7, 100 * day), false);
  assert.equal(expired(d, 7, 8 * day), false);
  assert.equal(expired(d, 7, 9 * day), true);
  assert.equal(lowSpace(1e9, 990e6), true);
  assert.equal(lowSpace(0, 0), false);
});
test("duplicate check compares contents beyond the first chunk", async () => {
  const prefix = new Uint8Array(1024 * 1024);
  const a = new Blob([prefix, "a"]),
    b = new Blob([prefix, "b"]);
  assert.equal(await identical(a, b), false);
  assert.equal(await identical(a, a.slice()), true);
});
test("do not accept incomplete or modified saved files", async () => {
  const handle = {
    createWritable: async () => ({
      write: async () => {},
      close: async () => {},
    }),
    getFile: async () => new Blob(["abc"]),
  };
  await verifiedSave(handle, new Blob(["abc"]));
  await assert.rejects(verifiedSave(handle, new Blob(["def"])));
  await assert.rejects(verifiedSave(handle, new Blob(["abcdef"])));
});
