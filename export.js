import { dimensions, encoding } from "./quality.js";
import { joined, lengthOf } from "./timeline.js";
import { toMov } from "./mov.js";
const supports = (mime) => globalThis.MediaRecorder?.isTypeSupported(mime);
const aac = "video/mp4;codecs=avc1,mp4a.40.2";
const opus = "video/mp4;codecs=avc1,opus";
const avc = [aac, opus].find(supports);
export const formats = [
  { extension: "webm", label: "WebM", mime: "video/webm" },
  { extension: "mp4", label: "MP4", mime: avc ?? "video/mp4" },
  {
    extension: "mov",
    label: "MOV",
    mime: avc === opus && !globalThis.AudioDecoder ? undefined : avc,
  },
].filter((f) => f.mime && supports(f.mime));
export const usesPcm = (format) =>
  format?.extension === "mov" && format.mime === opus;
function waitFor(el, event, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => done(Error("Media timed out. Retry with a supported video.")),
      30000,
    );
    const abort = () => done(signal.reason),
      ok = () => done(),
      fail = () => done(Error("Unable to decode media."));
    function done(error) {
      clearTimeout(timer);
      el.removeEventListener(event, ok);
      el.removeEventListener("error", fail);
      signal.removeEventListener("abort", abort);
      if (error) reject(error);
      else resolve();
    }
    el.addEventListener(event, ok);
    el.addEventListener("error", fail);
    signal.addEventListener("abort", abort);
    if (signal.aborted) abort();
  });
}
// Play retained intervals into one continuous canvas and audio stream. Keep seeks out of the recording.
export async function render(url, ranges, format, quality, signal, progress) {
  const mime = format.mime;
  if (!mime) throw Error("Unsupported export format.");
  const v = document.createElement("video"),
    canvas = document.createElement("canvas");
  const audio = new AudioContext(),
    dest = audio.createMediaStreamDestination();
  const src = audio.createMediaElementSource(v);
  const chunks = [];
  let stream, r;
  const total = lengthOf(ranges);
  let completed = 0;
  try {
    await audio.resume();
    v.preload = "auto";
    v.src = url;
    await waitFor(v, "loadeddata", signal);
    Object.assign(
      canvas,
      dimensions(v.videoWidth, v.videoHeight, quality.height),
    );
    const ctx = canvas.getContext("2d");
    stream = canvas.captureStream(quality.fps);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const recorder = (r = new MediaRecorder(stream, encoding(quality, mime)));
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    let failure = false;
    recorder.onerror = () => {
      failure = true;
    };
    for (const c of joined(ranges)) {
      signal.throwIfAborted();
      if (v.currentTime !== c.start / 1e6) {
        v.currentTime = c.start / 1e6;
        if (v.seeking) await waitFor(v, "seeked", signal);
      }
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      if (recorder.state === "inactive") recorder.start(1000);
      else recorder.resume();
      src.connect(dest);
      await v.play();
      await new Promise((resolve, reject) => {
        let id = 0,
          last = v.currentTime,
          changed = performance.now();
        const abort = () => finish(signal.reason);
        function finish(error) {
          clearInterval(id);
          signal.removeEventListener("abort", abort);
          if (error) reject(error);
          else resolve();
        }
        signal.addEventListener("abort", abort);
        id = window.setInterval(() => {
          const t = Math.round(v.currentTime * 1e6);
          if (signal.aborted) return abort();
          if (v.currentTime !== last) {
            last = v.currentTime;
            changed = performance.now();
          }
          if (
            v.error ||
            failure ||
            document.hidden ||
            performance.now() - changed > 15000
          )
            return finish(
              Error("Export interrupted. Keep this tab visible and retry."),
            );
          if (v.ended || t >= c.end) return finish();
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          progress(Math.min(1, (completed + t - c.start) / total));
        }, 16);
      });
      v.pause();
      src.disconnect();
      recorder.pause();
      completed += c.end - c.start;
    }
    await new Promise((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(Error("Encoding failed."));
      recorder.stop();
    });
    signal.throwIfAborted();
    if (failure || !chunks.length)
      throw Error("No video produced. Try another format.");
  } finally {
    if (r && r.state !== "inactive") r.stop();
    stream?.getTracks().forEach((t) => t.stop());
    v.pause();
    v.removeAttribute("src");
    v.load();
    await audio.close();
  }
  signal.throwIfAborted();
  const blob = new Blob(chunks, { type: mime.split(";")[0] });
  return format.extension === "mov"
    ? toMov(blob, usesPcm(format), signal)
    : blob;
}
