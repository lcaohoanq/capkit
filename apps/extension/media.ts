export type Options = {
  camera: boolean;
  mic: boolean;
  audio: boolean;
  quality?: { height: number; fps: number };
};
export async function openMedia(options: Options) {
  const tracks = new Set<MediaStreamTrack>();
  let context: AudioContext | undefined;
  function own(stream: MediaStream) {
    stream.getTracks().forEach((t) => tracks.add(t));
    return stream;
  }
  function close() {
    tracks.forEach((track) => track.stop());
    tracks.clear();
    if (context) void context.close();
    context = undefined;
  }
  try {
    const source = own(
      options.camera
        ? await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: options.mic,
          })
        : await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: options.audio,
            selfBrowserSurface: "exclude",
          } as DisplayMediaStreamOptions),
    );
    const video = source.getVideoTracks()[0];
    const q = options.quality;
    if (q) {
      const { width, height } = video.getSettings();
      const cap =
        q.height && width && height
          ? Math.min(1, q.height / Math.min(width, height))
          : 1;
      await video.applyConstraints({
        frameRate: { max: q.fps },
        ...(cap < 1 && width && height
          ? {
              width: { max: Math.floor(width * cap) },
              height: { max: Math.floor(height * cap) },
            }
          : {}),
      });
    }
    const audio = source.getAudioTracks();
    const missingAudio = !options.camera && options.audio && !audio.length;
    if (!options.camera && options.mic) {
      const mic = own(
        await navigator.mediaDevices.getUserMedia({ audio: true }),
      );
      audio.push(...mic.getAudioTracks());
    }
    let stream = new MediaStream([video, ...audio]);
    if (audio.length > 1) {
      context = new AudioContext();
      const dest = context.createMediaStreamDestination();
      for (const track of audio)
        context.createMediaStreamSource(new MediaStream([track])).connect(dest);
      await context.resume();
      stream = own(new MediaStream([video, ...dest.stream.getAudioTracks()]));
    }
    if (video.readyState === "ended")
      throw Error("Sharing ended before recording started.");
    return { stream, close, missingAudio };
  } catch (error) {
    close();
    throw error;
  }
}
