import { test } from "node:test";
import assert from "node:assert/strict";
import {
  joined,
  validate,
  fromNotes,
  bundle,
  unpack,
  original,
  split,
  lengthOf,
  locate,
  editedTime,
  slice,
  change,
} from "./timeline.ts";
const sec = 1000000;
const duration = 900 * sec;
const clips = original(duration);
const project = {
  version: 1,
  name: "demo.webm",
  mime: "video/webm",
  duration,
  ranges: clips,
  markers: [],
};
test("15 minute scenario keeps exactly 01:00–02:00 and 10:00–12:00", () => {
  const selected = [
    ...slice(clips, 60 * sec, 120 * sec),
    ...slice(clips, 600 * sec, 720 * sec),
  ];
  assert.equal(lengthOf(selected), 180 * sec);
  for (let i = 0; i < 180; i++) {
    const source = (i < 60 ? 60 + i : 540 + i) * sec;
    assert.equal(locate(selected, i * sec).source, source);
    assert.equal(editedTime(selected, source), i * sec);
  }
  assert.equal(locate(selected, 60 * sec - 1).source, 120 * sec - 1);
  assert.equal(editedTime(selected, 120 * sec), null);
  assert.equal(lengthOf(clips), 900 * sec);
});
test("apply overlapping exclusions across a split, map retained markers", () => {
  const { ranges, markers } = fromNotes(30 * sec, [
    { kind: "Split", at: 7000 },
    { kind: "Marker", at: 22000 },
    { kind: "Exclude", from: 5000, at: 15000 },
    { kind: "Exclude", from: 9000, at: 19000 },
  ]);
  assert.deepEqual(ranges, [
    { start: 0, end: 5 * sec },
    { start: 19 * sec, end: 30 * sec },
  ]);
  assert.equal(editedTime(ranges, markers[0]), 8 * sec);
  assert.equal(lengthOf(slice(ranges, 4 * sec, 6 * sec)), 2 * sec);
});
test("adjacent splits and undo/redo leave the original unchanged", () => {
  const first = { past: [], ranges: clips, future: [] };
  const next = change(first, split(clips, 20));
  assert.equal(split(next.ranges, 20), next.ranges);
  const prev = change(next, "undo");
  assert.deepEqual(prev.ranges, clips);
  assert.deepEqual(change(prev, "redo"), next);
  assert.equal(change(prev, split(clips, 42)).future.length, 0);
});
test("reject empty, reversed, overlapping and out-of-bounds ranges", () => {
  for (const ranges of [
    [],
    [{ start: 1, end: 0 }],
    [
      { start: 0, end: 3 },
      { start: 2, end: 5 },
    ],
    [{ start: 0, end: duration + 1 }],
    [{ start: 0, end: Infinity }],
  ]) {
    assert.throws(() => validate({ ...project, ranges }));
  }
});
test("portable bundle preserves source bytes, cuts and Unicode names", async () => {
  const file = new Blob([new Uint8Array([0, 255, 23, 14])]);
  const packed = bundle(
    { ...project, name: "Đoạn phim", ranges: split(clips, 400) },
    file,
  );
  const { project: p, source } = await unpack(packed);
  assert.equal(p.name, "Đoạn phim");
  assert.deepEqual(p.ranges, split(clips, 400));
  assert.deepEqual(await source.arrayBuffer(), await file.arrayBuffer());
  await assert.rejects(unpack(packed.slice(0, -1)), /Incomplete/);
});

test("encoder skips redundant seeks and preserves real gaps", () => {
  const parts = [
    { start: 0, end: 1 },
    { start: 1, end: 4 },
    { start: 8, end: 9 },
  ];
  assert.deepEqual(joined(parts), [
    { start: 0, end: 4 },
    { start: 8, end: 9 },
  ]);
  assert.equal(parts[0].end, 1);
});
