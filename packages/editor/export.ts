import { dimensions, encoding, type Quality } from "./quality";
import { joined, lengthOf, type Range } from "./timeline";
export const formats = ["video/webm", "video/mp4"].filter((m) =>
  globalThis.MediaRecorder?.isTypeSupported(m),
);
function waitFor(el: HTMLVideoElement, event: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => done(Error("Media timed out. Retry with a supported video.")),
      30000,
    );
    const abort = () => done(signal.reason),
      ok = () => done(),
      fail = () => done(Error("Unable to decode media."));
    function done(error?: Error) {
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
export async function render(
  url: string,
  ranges: Range[],
  mime: string,
  quality: Quality,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  const v = document.createElement("video"),
    canvas = document.createElement("canvas");
  const audio = new AudioContext(),
    dest = audio.createMediaStreamDestination();
  const src = audio.createMediaElementSource(v);
  const chunks: Blob[] = [];
  let stream: MediaStream | undefined, r: MediaRecorder | undefined;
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
    const ctx = canvas.getContext("2d")!;
    stream = canvas.captureStream(quality.fps);
    dest.stream.getAudioTracks().forEach((t) => stream!.addTrack(t));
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
      await new Promise<void>((resolve, reject) => {
        let id = 0,
          last = v.currentTime,
          changed = performance.now();
        const abort = () => finish(signal.reason);
        function finish(error?: Error) {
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
    await new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(Error("Encoding failed."));
      recorder.stop();
    });
    signal.throwIfAborted();
    if (failure || !chunks.length)
      throw Error("No video produced. Try another format.");
    return new Blob(chunks, { type: mime });
  } finally {
    if (r && r.state !== "inactive") r.stop();
    stream?.getTracks().forEach((t) => t.stop());
    v.pause();
    v.removeAttribute("src");
    v.load();
    await audio.close();
  }
}
