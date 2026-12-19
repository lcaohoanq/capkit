export type Quality = {
  height: number;
  fps: number;
  video: number;
  audio: number;
};
export const profiles: Record<string, Quality> = {
  Tiny: { height: 480, fps: 15, video: 500, audio: 64 },
  Small: { height: 720, fps: 24, video: 1000, audio: 80 },
  Balanced: { height: 1080, fps: 30, video: 2500, audio: 96 },
  High: { height: 1080, fps: 60, video: 5000, audio: 128 },
  Ultra: { height: 1440, fps: 60, video: 10000, audio: 160 },
};
export function dimensions(width: number, height: number, cap: number) {
  const scale = cap ? Math.min(1, cap / Math.min(width, height)) : 1;
  const even = (n: number) =>
    Math.max(2, Math.min(Math.floor(n / 2), Math.round((n * scale) / 2)) * 2);
  return { width: even(width), height: even(height) };
}
export function estimate(q: Quality, seconds: number) {
  return ((q.video + q.audio) * seconds) / 8000;
}
export function budget(bytes: number, seconds: number, audio: number) {
  const video = Math.floor(
    ((bytes * 0.95 - 4096) * 8) / seconds / 1000 - audio,
  );
  if (!Number.isFinite(video) || video < 100)
    throw Error("Target too small. Shorten the video or raise the file limit.");
  return Math.min(100000, video);
}
export function encoding(
  q: Quality,
  mime: string,
  withAudio = true,
): MediaRecorderOptions {
  const types =
    mime === "video/webm"
      ? ["vp9", "vp8"].map(
          (c) => mime + ";codecs=" + c + (withAudio ? ",opus" : ""),
        )
      : [];
  const mimeType = [...types, mime].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
  if (!mimeType) throw Error("This browser cannot encode the selected format.");
  return {
    mimeType,
    videoBitsPerSecond: q.video * 1000,
    ...(withAudio ? { audioBitsPerSecond: q.audio * 1000 } : {}),
  };
}
