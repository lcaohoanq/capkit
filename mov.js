// Convert only Chromium MediaRecorder's fragmented H.264 output. Never parse
// imported files here. Keep AVC/AAC packets intact and flatten the runs into
// QuickTime sample tables, one contiguous chunk per track.
const unsupported = () => {
  throw Error("Unexpected MP4 layout. Try WebM or MP4.");
};
const text = new TextEncoder();
function words(...values) {
  const bytes = new Uint8Array(values.length * 4),
    view = new DataView(bytes.buffer);
  values.forEach((value, i) => view.setUint32(4 * i, value));
  return bytes;
}
function box(name, ...parts) {
  const body = new Blob(parts);
  if (body.size > 0xffffffff - 8)
    throw Error("MOV exceeds 4 GB. Export a shorter selection.");
  return new Blob([words(8 + body.size), text.encode(name), body]);
}
function children(bytes, type, start = 8) {
  const result = [];
  for (let at = start; at < bytes.length;) {
    const size = read(bytes, at);
    if (size < 8 || at + size > bytes.length) unsupported();
    if (String.fromCharCode(...bytes.subarray(at + 4, at + 8)) === type)
      result.push(bytes.subarray(at, at + size));
    at += size;
  }
  return result;
}
function child(bytes, type) {
  return children(bytes, type)[0] ?? unsupported();
}
function read(bytes, offset) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.length).getUint32(
    offset,
  );
}
function trackInfo(trak) {
  const header = child(trak, "tkhd"),
    mdia = child(trak, "mdia"),
    media = child(mdia, "mdhd"),
    minf = child(mdia, "minf");
  const description = child(child(minf, "stbl"), "stsd");
  const codec = String.fromCharCode(...description.subarray(20, 24));
  return {
    header,
    media,
    minf,
    handler: child(mdia, "hdlr"),
    description,
    codec,
    id: read(header, header[8] ? 28 : 20),
    scale: read(media, media[8] ? 28 : 20),
    packets: [],
    times: [],
    keys: [],
    duration: 0,
  };
}
function collect(bytes, fragment, tracks) {
  for (const traf of children(fragment, "traf")) {
    const head = child(traf, "tfhd"),
      run = child(traf, "trun");
    const track = tracks.find((t) => t.id === read(head, 12));
    const flags = read(run, 8) & 0xffffff;
    // Explicit data offset, per-sample size and duration, optional first flags.
    if (
      !track ||
      ![0x301, 0x305].includes(flags) ||
      children(traf, "trun").length !== 1
    )
      unsupported();
    let offset = fragment.byteOffset + read(run, 16),
      cursor = flags === 0x305 ? 24 : 20;
    const count = read(run, 12);
    if (
      count &&
      track.codec === "avc1" &&
      !(read(flags === 0x305 ? run : head, flags === 0x305 ? 20 : 16) & 0x10000)
    )
      track.keys.push(track.packets.length + 1);
    for (let i = 0; i < count; i++, cursor += 8) {
      const duration = read(run, cursor),
        size = read(run, cursor + 4);
      if (!size || offset + size > bytes.length) unsupported();
      track.packets.push(bytes.subarray(offset, offset + size));
      track.times.push(duration);
      track.duration += duration;
      offset += size;
    }
  }
}
async function decodeOpus(track, signal) {
  const chunks = [];
  let failure;
  const decoder = new AudioDecoder({
    error: (e) => (failure = e),
    output: (frame) => {
      try {
        const data = new Int16Array(frame.numberOfFrames * 2);
        if (frame.numberOfChannels !== 2 || frame.sampleRate !== 48000)
          unsupported();
        frame.copyTo(data, { format: "s16", planeIndex: 0 });
        chunks.push(data);
      } catch (e) {
        failure = e;
      } finally {
        frame.close();
      }
    },
  });
  try {
    decoder.configure({
      codec: "opus",
      sampleRate: 48000,
      numberOfChannels: 2,
    });
    let timestamp = 0;
    for (const [i, data] of track.packets.entries()) {
      signal.throwIfAborted();
      if (failure) throw failure;
      decoder.decode(new EncodedAudioChunk({ type: "key", timestamp, data }));
      timestamp += Math.round((track.times[i] * 1e6) / track.scale);
      if (i % 128 === 127) await decoder.flush();
    }
    await decoder.flush();
    if (failure) throw failure;
  } finally {
    if (decoder.state !== "closed") decoder.close();
  }
  track.packets = chunks;
  track.duration = chunks.reduce((n, c) => n + c.length / 2, 0);
  track.scale = 48000;
  // Little-endian signed 16-bit stereo PCM, version 0 sound description.
  track.description = box(
    "stsd",
    words(0, 1),
    box("sowt", words(0, 1, 0, 0, 0x20010, 0, 48000 * 65536)),
  );
}
function setDuration(header, offset, n) {
  const view = new DataView(header.buffer, header.byteOffset, header.length);
  if (header[8]) view.setBigUint64(offset + 8, BigInt(n));
  else view.setUint32(offset, n);
}
function buildTrack(t, offset, movieScale) {
  const video = t.codec === "avc1",
    pcm = t.codec === "Opus";
  const count = pcm ? t.duration : t.packets.length;
  if (!count || !t.duration || (video && !t.keys.length)) unsupported();
  const durations = pcm ? words(count, 1) : t.times.map((n) => words(1, n));
  const sizes = pcm
    ? words(0, 4, count)
    : new Blob([words(0, 0, count), ...t.packets.map((p) => words(p.length))]);
  const table = box(
    "stbl",
    t.description,
    box(
      "stts",
      words(0, pcm ? 1 : count),
      new Blob(pcm ? [durations] : durations),
    ),
    box("stsc", words(0, 1, 1, count, 1)),
    box("stsz", sizes),
    box("stco", words(0, 1, offset)),
    ...(video ? [box("stss", words(0, t.keys.length, ...t.keys))] : []),
  );
  setDuration(t.header, 28, Math.round((t.duration * movieScale) / t.scale));
  setDuration(t.media, 24, t.duration);
  const minf = box(
    "minf",
    child(t.minf, video ? "vmhd" : "smhd"),
    child(t.minf, "dinf"),
    table,
  );
  return box("trak", t.header, box("mdia", t.media, t.handler, minf));
}
export async function toMov(blob, pcm, signal) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  signal.throwIfAborted();
  // Top-level atoms have no enclosing header.
  const atoms = (type) => children(bytes, type, 0);
  const movie = atoms("moov")[0] ?? unsupported(),
    header = child(movie, "mvhd");
  const scale = read(header, header[8] ? 28 : 20);
  const tracks = children(movie, "trak").map(trackInfo);
  const audio = tracks.find((t) => t.codec === (pcm ? "Opus" : "mp4a"));
  if (tracks.length !== 2 || !tracks.some((t) => t.codec === "avc1") || !audio)
    unsupported();
  for (const fragment of atoms("moof")) collect(bytes, fragment, tracks);
  if (pcm) await decodeOpus(audio, signal);
  signal.throwIfAborted();
  const brand = box("ftyp", "qt  ", words(0), "qt  ");
  const chunks = tracks.map((t) => new Blob(t.packets));
  const data = box("mdat", ...chunks);
  setDuration(
    header,
    24,
    Math.round(Math.max(...tracks.map((t) => t.duration / t.scale)) * scale),
  );
  const tables = tracks.map((t, i) =>
    buildTrack(t, brand.size + 8 + (i ? chunks[0].size : 0), scale),
  );
  return new Blob([brand, data, box("moov", header, ...tables)], {
    type: "video/quicktime",
  });
}
