// Integer microseconds. End points are exclusive.
export type Range = { start: number; end: number };
export type Project = {
  version: 1;
  name: string;
  duration: number;
  ranges: Range[];
  markers: number[];
  mime: string;
};
export type History = { past: Range[][]; ranges: Range[]; future: Range[][] };
export const lengthOf = (clips: Range[]) =>
  clips.reduce((sum, c) => sum + c.end - c.start, 0);
export const original = (duration: number) => [{ start: 0, end: duration }];
export function validate(p: Project) {
  if (
    p?.version !== 1 ||
    typeof p.name !== "string" ||
    typeof p.mime !== "string" ||
    !Number.isSafeInteger(p.duration) ||
    p.duration <= 0 ||
    !Array.isArray(p.ranges) ||
    !p.ranges.length ||
    !Array.isArray(p.markers) ||
    p.markers.some((t) => !Number.isSafeInteger(t) || t < 0 || t > p.duration)
  )
    throw Error("Invalid CapKit project.");
  let prev = 0;
  for (const { start, end } of p.ranges) {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < prev ||
      start >= end ||
      end > p.duration
    )
      throw Error("Invalid clip boundaries.");
    prev = end;
  }
  return p;
}
export function locate(clips: Range[], time: number) {
  let offset = 0;
  for (const [index, c] of clips.entries()) {
    const next = offset + c.end - c.start;
    if (time < next || index === clips.length - 1)
      return {
        index,
        offset,
        source: c.start + Math.max(0, Math.min(next, time) - offset),
      };
    offset = next;
  }
  throw Error("Empty timeline.");
}
export function editedTime(clips: Range[], source: number) {
  let offset = 0;
  for (const c of clips) {
    if (source >= c.start && source < c.end) return offset + source - c.start;
    offset += c.end - c.start;
  }
  return null;
}
export function split(clips: Range[], time: number) {
  const { index, source } = locate(clips, time),
    c = clips[index];
  if (source <= c.start || source >= c.end) return clips;
  return [
    ...clips.slice(0, index),
    { start: c.start, end: source },
    { start: source, end: c.end },
    ...clips.slice(index + 1),
  ];
}
export function slice(clips: Range[], a: number, b: number) {
  let offset = 0;
  return clips.flatMap((c) => {
    const start = Math.max(c.start, c.start + a - offset),
      end = Math.min(c.end, c.start + b - offset);
    offset += c.end - c.start;
    return end > start ? [{ start, end }] : [];
  });
}
export function fromNotes(
  duration: number,
  notes: { kind: string; at: number; from?: number }[],
) {
  let ranges = original(duration);
  const markers: number[] = [];
  for (const n of notes) {
    const t = Math.min(duration, Math.max(0, Math.round(n.at * 1000)));
    if (n.kind === "Marker") markers.push(t);
    if (n.kind === "Split") {
      const pos = editedTime(ranges, t);
      if (pos !== null) ranges = split(ranges, pos);
    }
    if (n.kind === "Exclude" && n.from !== undefined) {
      const a = Math.max(0, Math.round(n.from * 1000));
      if (a >= t) continue;
      ranges = ranges.flatMap((c) =>
        c.end <= a || c.start >= t
          ? [c]
          : [
              { start: c.start, end: a },
              { start: t, end: c.end },
            ].filter((x) => x.end > x.start),
      );
    }
  }
  return { ranges, markers };
}
export function change(h: History, next: Range[] | "undo" | "redo"): History {
  if (next === "undo")
    return h.past.length
      ? {
          past: h.past.slice(0, -1),
          ranges: h.past.at(-1)!,
          future: [h.ranges, ...h.future],
        }
      : h;
  if (next === "redo")
    return h.future.length
      ? {
          past: [...h.past, h.ranges],
          ranges: h.future[0],
          future: h.future.slice(1),
        }
      : h;
  return !next.length || next === h.ranges
    ? h
    : { past: [...h.past.slice(-99), h.ranges], ranges: next, future: [] };
}
export function bundle(p: Project, source: Blob) {
  const data = new TextEncoder().encode(
    JSON.stringify({ ...validate(p), bytes: source.size }),
  );
  const header = new DataView(new ArrayBuffer(4));
  header.setUint32(0, data.length);
  return new Blob([header, data, source], { type: "application/octet-stream" });
}
export async function unpack(file: Blob) {
  if (file.size < 4) throw Error("Incomplete project.");
  const size = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
  if (size > 4000000 || size + 4 >= file.size)
    throw Error("Missing source media or invalid project.");
  const data = JSON.parse(await file.slice(4, 4 + size).text());
  const project = validate(data);
  const source = file.slice(4 + size, file.size, project.mime);
  if (source.size !== data.bytes) throw Error("Incomplete source media.");
  return { project, source };
}

// A split with no removed footage needs no decoder seek or encoder pause.
export function joined(clips: Range[]) {
  const out: Range[] = [];
  for (const clip of clips) {
    const last = out.at(-1);
    if (last?.end === clip.start) last.end = clip.end;
    else out.push({ ...clip });
  }
  return out;
}
