import assert from "node:assert/strict";
import test from "node:test";
import { releaseVersion } from "./release-version.mjs";

test("choose the highest stable patch across branches, ignoring variant tags", () => {
  assert.equal(releaseVersion(["v0.4.3", "v0.4.4", "v0.4.4-lite"], [], "0.4.3"), "0.4.5");
  assert.equal(releaseVersion(["v0.4.9", "v0.4.10", "v1.0.0-beta"], [], "0.4.3"), "0.4.11");
  assert.equal(releaseVersion([], [], "0.4.3"), "0.4.4");
});

test("reuse the tag on a previously published commit", () => {
  assert.equal(releaseVersion(["v0.4.7"], ["v0.4.5"], "0.4.3"), "0.4.5");
});

test("reject a patch outside Chromium's supported range", () => {
  assert.throws(() => releaseVersion(["v1.2.65535"], [], "0.4.3"), /patch limit/);
});
