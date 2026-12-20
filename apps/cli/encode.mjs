import { stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { profiles, dimensions, budget } from "../../packages/editor/quality.ts";

function invalid(message) {
  throw Object.assign(Error(message), { code: "USAGE" });
}
function number(text, min, max) {
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max)
    invalid("Expected integer " + min + "–" + max);
  return value;
}
export function targetBytes(text) {
  if (text === undefined) return 0;
  const match = /^(\d+(?:\.\d+)?)(MB|KB|GB)$/i.exec(text);
  if (!match) invalid("Expected --target-size 25MB");
  const bytes = Math.floor(
    Number(match[1]) * { KB: 1e3, MB: 1e6, GB: 1e9 }[match[2].toUpperCase()],
  );
  if (!Number.isSafeInteger(bytes) || bytes < 1) invalid("Invalid target size");
  return bytes;
}
export async function encode({
  file,
  part,
  info,
  graph,
  h264,
  seconds,
  opts,
  run,
}) {
  const preset = opts.preset?.toLowerCase();
  const entry = Object.entries(profiles).find(
    ([key]) => key.toLowerCase() === preset,
  );
  if (preset !== undefined && !entry) invalid("Unknown quality preset");
  const profile = entry?.[1];
  const height =
    opts.resolution === undefined
      ? (profile?.height ?? 0)
      : opts.resolution === "original"
        ? 0
        : number(opts.resolution.replace(/p$/, ""), 144, 4320);
  const fps = opts.fps === undefined ? profile?.fps : number(opts.fps, 1, 120);
  const audio = number(opts["audio-kbps"] ?? profile?.audio ?? 96, 32, 320);
  const target = targetBytes(opts["target-size"]);
  if (
    [opts.crf, opts["video-kbps"], opts["target-size"]].filter(
      (v) => v !== undefined,
    ).length > 1
  )
    invalid("Choose one of CRF, bitrate or target size");
  const crf = number(opts.crf ?? (h264 ? 23 : 31), 0, h264 ? 51 : 63);
  let rate = target
    ? budget(target, seconds, info.audio ? audio : 0)
    : opts["video-kbps"] !== undefined
      ? number(opts["video-kbps"], 100, 100000)
      : opts.crf === undefined
        ? profile?.video
        : undefined;
  const hw = opts.encoder === "nvenc";
  if (opts.encoder && opts.encoder !== "software" && !hw)
    invalid("Encoder must be software or nvenc");
  if (hw && (!h264 || target))
    invalid("NVENC requires MP4 or MOV without a target size");
  const size = dimensions(info.width, info.height, height);
  const filters = [
    "scale=" + size.width + ":" + size.height + ":flags=lanczos",
    "setsar=1",
  ];
  if (fps)
    filters.push(
      "fps=fps='if(gt(source_fps,0),min(source_fps," + fps + ")," + fps + ")'",
    );
  graph.push("[v]" + filters.join(",") + "[out]");
  const base = [
    "-v",
    "error",
    "-nostdin",
    "-y",
    "-i",
    file,
    "-filter_complex",
    graph.join(";"),
    "-map",
    "[out]",
    ...(info.audio
      ? ["-map", "[a]", "-c:a", h264 ? "aac" : "libopus", "-b:a", audio + "k"]
      : []),
    "-c:v",
    hw ? "h264_nvenc" : h264 ? "libx264" : "libvpx-vp9",
    "-pix_fmt",
    "yuv420p",
    ...(!h264 ? ["-deadline", "good", "-cpu-used", "4"] : []),
  ];
  for (let attempt = 0; attempt < 3; attempt++) {
    const args = [
      ...base,
      ...(rate
        ? ["-b:v", rate + "k"]
        : hw
          ? ["-cq", String(crf), "-b:v", "0"]
          : ["-crf", String(crf), ...(!h264 ? ["-b:v", "0"] : [])]),
    ];
    const passlog = join(dirname(part), "pass");
    if (target)
      await run("ffmpeg", [
        ...args,
        "-pass",
        "1",
        "-passlogfile",
        passlog,
        "-f",
        "null",
        "-",
      ]);
    await run("ffmpeg", [
      ...args,
      ...(target ? ["-pass", "2", "-passlogfile", passlog] : []),
      ...(h264 ? ["-movflags", "+faststart"] : []),
      part,
    ]);
    const bytes = (await stat(part)).size;
    if (!target || bytes <= target)
      return {
        bytes,
        ...(target ? { targetBytes: target } : {}),
        ...(rate ? { videoKbps: rate } : { crf }),
      };
    rate = Math.floor(((rate * target) / bytes) * 0.9);
    if (rate < 100) break;
  }
  throw Error(
    "Cannot fit target size. Reduce resolution or increase the limit.",
  );
}
