import { encode } from "./encode.mjs";
import { spawnSync } from "node:child_process";
import { openAsBlob } from "node:fs";
import { createWriteStream } from "node:fs";
import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  rm,
  link,
  writeFile,
} from "node:fs/promises";
import { resolve, extname, join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { pipeline } from "node:stream/promises";
import {
  unpack,
  joined,
  lengthOf,
  original,
  slice,
} from "../../packages/editor/timeline.ts";

export function usage(message) {
  throw Object.assign(Error(message), { code: "USAGE" });
}
export async function publish(output, produce) {
  const path = resolve(output);
  await mkdir(dirname(path), { recursive: true });
  const dir = await mkdtemp(join(dirname(path), ".capkit-"));
  const part = join(dir, "output" + extname(path));
  try {
    const info = await produce(part);
    await link(part, path);
    return { path, ...info };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
// File descriptors keep long tool logs out of memory.
async function run(program, args) {
  const dir = await mkdtemp(join(tmpdir(), "capkit-tool-"));
  try {
    const log = join(dir, "output");
    const file = await open(log, "w");
    let result;
    try {
      result = spawnSync(program, args, {
        stdio: ["ignore", file.fd, file.fd],
      });
    } finally {
      await file.close();
    }
    if (result.error) throw result.error;
    const text = await readFile(log, "utf8");
    if (result.status !== 0)
      throw Error(program + " failed: " + text.slice(-1000));
    return text;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export async function probe(path) {
  const data = JSON.parse(
    await run("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=codec_type,width,height:stream_side_data=rotation",
      "-of",
      "json",
      path,
    ]),
  );
  const video = data.streams.find((s) => s.codec_type === "video");
  if (!video) throw Error("No video track.");
  const rotated = video.side_data_list?.some(
    (item) => Math.abs(item.rotation) % 180 === 90,
  );
  return {
    duration: Math.round(Number(data.format.duration) * 1e6),
    audio: data.streams.some((s) => s.codec_type === "audio"),
    width: rotated ? video.height : video.width,
    height: rotated ? video.width : video.height,
  };
}
export function timestamp(str) {
  if (!/^(?:\d+:){0,2}\d+(?:\.\d{1,6})?$/.test(str))
    usage("Use seconds or HH:MM:SS.sss");
  const parts = str.split(":").map(Number);
  if (parts.slice(1).some((n) => n >= 60)) usage("Invalid timestamp");
  const t = Math.round(parts.reduce((s, n) => s * 60 + n, 0) * 1e6);
  if (!Number.isSafeInteger(t)) usage("Invalid timestamp");
  return t;
}
export function edits(clips, action, opts) {
  const total = lengthOf(clips);
  if (action === "trim") {
    const a = timestamp(opts.from ?? "0"),
      b = opts.to === undefined ? total : timestamp(opts.to);
    if (a >= b || b > total) usage("Trim is outside the timeline");
    return slice(clips, a, b);
  }
  if (action === "cut") {
    const spans = (opts.remove ?? "")
      .split(",")
      .map((pair) => {
        const parts = pair.split("-");
        if (parts.length !== 2)
          usage("Expected --remove START-END[,START-END]");
        return parts.map(timestamp);
      })
      .sort((a, b) => a[0] - b[0]);
    let pos = 0;
    const keep = [];
    for (const [start, end] of spans) {
      if (start < pos || end <= start || end > total)
        usage("Invalid or overlapping cut");
      keep.push(...slice(clips, pos, start));
      pos = end;
    }
    keep.push(...slice(clips, pos, total));
    if (!keep.length) usage("Cut would remove the whole video");
    return keep;
  }
  return clips;
}
export async function edit(input, action, opts) {
  const target = opts.output;
  if (!target || !input || ![".mp4", ".mov", ".webm"].includes(extname(target)))
    usage("Specify input and --output FILE.webm, FILE.mp4 or FILE.mov");
  return publish(target, async (part) => {
    let file = resolve(input),
      clips;
    if (file.endsWith(".capkit")) {
      const { project, source } = await unpack(await openAsBlob(file));
      clips = project.ranges;
      file = join(dirname(part), "source");
      await pipeline(source.stream(), createWriteStream(file));
    }
    const info = await probe(file);
    if (!clips && !info.duration) {
      // Browser WebM recordings often omit duration until remuxed.
      const indexed = join(dirname(part), "indexed.mkv");
      await run("ffmpeg", [
        "-v",
        "error",
        "-nostdin",
        "-i",
        file,
        "-c",
        "copy",
        indexed,
      ]);
      file = indexed;
      info.duration = (await probe(file)).duration;
    }
    if (!clips && !info.duration) throw Error("Unknown video duration");
    const ranges = joined(
      edits(clips ?? original(info.duration), action, opts),
    );
    const graph = [],
      labels = [];
    ranges.forEach(({ start, end }, i) => {
      const span = "start=" + start / 1e6 + ":end=" + end / 1e6;
      graph.push("[0:v:0]trim=" + span + ",setpts=PTS-STARTPTS[v" + i + "]");
      labels.push("[v" + i + "]");
      if (info.audio) {
        graph.push(
          "[0:a:0]atrim=" + span + ",asetpts=PTS-STARTPTS[a" + i + "]",
        );
        labels.push("[a" + i + "]");
      }
    });
    graph.push(
      labels.join("") +
        "concat=n=" +
        ranges.length +
        ":v=1:a=" +
        Number(info.audio) +
        "[v]" +
        (info.audio ? "[a]" : ""),
    );
    const compression = await encode({
      file,
      part,
      info,
      graph,
      h264: !target.endsWith(".webm"),
      seconds: lengthOf(ranges) / 1e6,
      opts,
      run,
    });
    const out = await probe(part);
    return {
      ...compression,
      durationMs: out.duration / 1000,
      plannedMs: lengthOf(ranges) / 1000,
      audio: out.audio,
      width: out.width,
      height: out.height,
    };
  });
}
export async function assemble(dir, segments, target) {
  if (!target.endsWith(".webm")) usage("Recording output must end in .webm");
  return publish(target, async (part) => {
    const playlist = join(dir, "parts.txt");
    await writeFile(
      playlist,
      segments.map((name) => "file " + name).join("\n") + "\n",
    );
    await run("ffmpeg", [
      "-v",
      "error",
      "-nostdin",
      "-f",
      "concat",
      "-safe",
      "1",
      "-i",
      playlist,
      "-c",
      "copy",
      part,
    ]);
    const info = await probe(part);
    return { durationMs: info.duration / 1000, audio: false };
  });
}
