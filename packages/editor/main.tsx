import { QualityPicker, useQuality } from "./QualityPicker";
import { budget, estimate } from "./quality";
import { verifiedSave, removeRecording } from "./files";
const picker = (
  window as Window & {
    showSaveFilePicker?: (o: {
      suggestedName: string;
    }) => Promise<FileSystemFileHandle>;
  }
).showSaveFilePicker;
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Upload,
  Save,
  Package,
  Trash2,
  Play,
  Pause,
  Undo2,
  Redo2,
  StepBack,
  StepForward,
  Scissors,
  Download,
  Sun,
  Moon,
  Film,
  Flag,
} from "lucide-react";
import { Brand, IconButton as Btn } from "../ui";
import {
  fromNotes,
  original,
  lengthOf,
  locate,
  editedTime,
  slice,
  split,
  change,
  bundle,
  unpack,
  validate,
  type History,
  type Project,
  type Range,
} from "./timeline";
import { library, loadMedia, store } from "./storage";
import { render, formats, usesPcm } from "./export";
import "../ui/tokens.css";
import "../../apps/playground/style.css";
import "./style.css";
type DocumentData = {
  recordingId?: string;
  id: string;
  project: Project;
  source: Blob;
};
const stamp = (us: number) => {
  const ms = Math.round(us / 1000);
  return (
    Math.floor(ms / 60000) +
    ":" +
    String(Math.floor(ms / 1000) % 60).padStart(2, "0") +
    "." +
    String(ms % 1000).padStart(3, "0")
  );
};
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function duration(file: Blob) {
  const v = document.createElement("video");
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => fail(), 20000);
      function fail() {
        clearTimeout(timeout);
        reject(
          Error("Cannot read video duration. Try a different local video."),
        );
      }
      function ready() {
        if (v.videoWidth && Number.isFinite(v.duration) && v.duration > 0) {
          clearTimeout(timeout);
          resolve(Math.round(v.duration * 1e6));
        }
      }
      v.onerror = fail;
      v.ondurationchange = ready;
      v.onloadedmetadata = () => {
        ready();
        if (!Number.isFinite(v.duration)) v.currentTime = 1e9;
      };
      v.src = url;
    });
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}
function App() {
  const [dark, theme] = useState(localStorage.theme !== "light"),
    [doc, open] = useState<DocumentData | null>(null);
  const [saved, list] = useState<Awaited<ReturnType<typeof library>>>([]),
    [message, say] = useState(""),
    [busy, lock] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const refresh = () =>
    library()
      .then(list)
      .catch(() =>
        say("Local storage unavailable. Use a portable project to keep edits."),
      );
  async function load(file: File, recording = false) {
    say("Opening…");
    try {
      if (file.name.endsWith(".capkit")) {
        const data = await unpack(file);
        open({ ...data, id: crypto.randomUUID() });
        say("");
        return;
      }
      let recordingId: string | undefined;
      let notes = [],
        elapsed = 0;
      if (recording) {
        const dir = await (
          await navigator.storage.getDirectory()
        ).getDirectoryHandle("recordings");
        try {
          const data = JSON.parse(
            await (
              await (
                await dir.getFileHandle(file.name.replace(".webm", ".json"))
              ).getFile()
            ).text(),
          );
          if (data.complete) recordingId = file.name.slice(0, -5);
          notes = data.notes;
          elapsed = data.elapsed;
        } catch {}
      }
      const us =
        elapsed > 0 ? Math.round(elapsed * 1000) : await duration(file);
      const { ranges, markers } = fromNotes(us, notes);
      const project = validate({
        version: 1,
        duration: us,
        ranges: ranges.length ? ranges : original(us),
        markers,
        mime: file.type || (recording ? "video/webm" : ""),
        name: file.name,
      });
      open({ id: crypto.randomUUID(), source: file, project, recordingId });
      say(
        ranges.length
          ? ""
          : "Exclusions covered the entire recording. Showing the original.",
      );
    } catch (e) {
      say(String(e));
    }
  }
  useEffect(() => {
    void refresh();
    const id = new URLSearchParams(location.search).get("recording");
    if (
      location.protocol === "chrome-extension:" &&
      id &&
      /^[a-f0-9-]{36}$/.test(id)
    ) {
      navigator.storage
        .getDirectory()
        .then((root) => root.getDirectoryHandle("recordings"))
        .then((dir) => dir.getFileHandle(id + ".webm"))
        .then((handle) => handle.getFile())
        .then((f) => load(f, true))
        .catch(() =>
          say("Recording missing. Open a downloaded video instead."),
        );
    }
  }, []);
  async function save(data: DocumentData) {
    try {
      await store(data.id, data.project, data.source);
      say("Project saved on this device.");
      await refresh();
    } catch {
      say(
        "Could not save locally. Check free space or download a portable project.",
      );
    }
  }
  return (
    <div className={"cut " + (dark ? "dark" : "light")}>
      <div className="bar">
        <Brand />
        <b>Video editor</b>
        <div className="spacer" />
        <input
          hidden
          ref={input}
          type="file"
          accept="video/*,.capkit"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = "";
          }}
        />
        <button disabled={busy} onClick={() => input.current?.click()}>
          <Upload />
          Open file
        </button>
        <Btn
          label="Switch theme"
          icon={dark ? Sun : Moon}
          onClick={() => {
            theme(!dark);
            localStorage.theme = dark ? "light" : "dark";
          }}
        />
      </div>
      {message && <p role="status">{message}</p>}
      {doc ? (
        <Workspace key={doc.id} doc={doc} save={save} say={say} lock={lock} />
      ) : (
        <div
          className="blank"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) void load(f);
          }}
        >
          <Film />
          <h1>Cut a video</h1>
          <p>
            Drop a video or .capkit project here. Files stay on this device.
          </p>
          <button className="export" onClick={() => input.current?.click()}>
            Choose local file
          </button>
        </div>
      )}
      <h5>
        Saved projects ·{" "}
        {(saved.reduce((a, d) => a + d.bytes, 0) / 1048576).toFixed(1)} MB
      </h5>
      {saved.map((d) => (
        <div className="bar" key={d.id}>
          <button
            disabled={busy}
            onClick={async () => {
              try {
                const source = await loadMedia(d.id);
                if (!source) throw Error("Missing source media.");
                open(null);
                setTimeout(() => open({ ...d, source }), 0);
                say("");
              } catch (e) {
                say(String(e));
              }
            }}
          >
            {d.project.name}
          </button>
          <small>{stamp(lengthOf(d.project.ranges))}</small>
          <div className="spacer" />
          <Btn
            icon={Trash2}
            label="Delete saved project"
            disabled={busy}
            onClick={async () => {
              if (
                confirm("Delete this saved project and its local media copy?")
              ) {
                await store(d.id);
                if (doc?.id === d.id) open(null);
                await refresh();
              }
            }}
          />
        </div>
      ))}
    </div>
  );
}
function Workspace({
  doc,
  save,
  say,
  lock,
}: {
  doc: DocumentData;
  save: (d: DocumentData) => Promise<void>;
  say: (s: string) => void;
  lock: (b: boolean) => void;
}) {
  const { project: p, source } = doc;
  const [url, setUrl] = useState(""),
    [h, set] = useState<History>({ past: [], ranges: p.ranges, future: [] });
  const [pos, at] = useState(0),
    [playing, play] = useState(false),
    [zoom, scale] = useState(1);
  const [a, left] = useState(0),
    [b, right] = useState(lengthOf(p.ranges));
  const [quality, setQuality] = useQuality("exportQuality");
  const [limit, setLimit] = useState("");
  const [remove, setRemove] = useState(false);
  const [format, choose] = useState(formats[0]),
    [progress, report] = useState<number | null>(null);
  const outputQuality = usesPcm(format) ? { ...quality, audio: 1536 } : quality;
  const video = useRef<HTMLVideoElement>(null),
    cancel = useRef<AbortController | null>(null);
  const clips = h.ranges,
    total = lengthOf(clips),
    current = locate(clips, pos);
  const data = { ...doc, project: { ...p, ranges: clips } };
  const exporting = progress !== null;
  useEffect(() => {
    const u = URL.createObjectURL(source);
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      cancel.current?.abort();
    };
  }, [source]);
  function seek(t: number, ranges = clips) {
    const clamped = Math.min(lengthOf(ranges), Math.max(0, t));
    at(clamped);
    if (video.current)
      video.current.currentTime = locate(ranges, clamped).source / 1e6;
  }
  function pause() {
    video.current?.pause();
    play(false);
  }
  function edit(action: Range[] | "undo" | "redo") {
    pause();
    const next = change(h, action);
    set(next);
    left(0);
    right(lengthOf(next.ranges));
    seek(Math.min(pos, lengthOf(next.ranges)), next.ranges);
    say("");
  }
  useEffect(() => {
    if (!playing) return;
    const v = video.current!;
    let id = 0,
      index = current.index,
      offset = current.offset;
    function update() {
      const clip = clips[index];
      if (!v.seeking) {
        const time = Math.round(v.currentTime * 1e6);
        if (time >= clip.end || v.ended) {
          offset += clip.end - clip.start;
          if (++index === clips.length) {
            pause();
            at(total);
            return;
          }
          if (clip.end !== clips[index].start)
            v.currentTime = clips[index].start / 1e6;
          if (v.paused) void v.play().catch(() => pause());
          at(offset);
        } else at(offset + Math.max(0, time - clip.start));
      }
      id = requestAnimationFrame(update);
    }
    id = requestAnimationFrame(update);
    return () => cancelAnimationFrame(id);
  }, [playing, clips]);
  function scrub(t: number) {
    pause();
    seek(t);
  }
  async function output(ranges: Range[]) {
    pause();
    const controller = new AbortController();
    cancel.current = controller;
    lock(true);
    report(0);
    say("");
    try {
      const seconds = lengthOf(ranges) / 1e6;
      const target = limit ? Math.floor(Number(limit) * 1e6) : 0;
      if (limit && (!Number.isSafeInteger(target) || target <= 0))
        throw Error("Enter a positive MB limit.");
      const q = { ...quality };
      if (target)
        q.video = Math.min(q.video, budget(target, seconds, outputQuality.audio));
      const name = "CapKit-edit." + format.extension;
      const shouldRemove = remove && doc.recordingId && ranges === clips;
      const handle =
        shouldRemove && picker
          ? await picker.call(window, { suggestedName: name })
          : null;
      let blob = await render(
        url,
        ranges,
        format,
        q,
        controller.signal,
        report,
      );
      if (target && blob.size > target) {
        q.video = Math.floor(((q.video * target) / blob.size) * 0.88);
        if (q.video >= 100) {
          say("Retrying with a lower bitrate…");
          report(0);
          blob = await render(
            url,
            ranges,
            format,
            q,
            controller.signal,
            report,
          );
        }
        if (blob.size > target)
          throw Error(
            "Cannot fit this limit. Try a lower resolution or a larger target.",
          );
      }
      controller.signal.throwIfAborted();
      if (handle && doc.recordingId) {
        await verifiedSave(handle, blob);
        const actual = await duration(blob);
        if (Math.abs(actual / 1e6 - seconds) > Math.max(0.5, seconds * 0.02))
          throw Error("Saved video duration differs. Original retained.");
        controller.signal.throwIfAborted();
        await removeRecording(doc.recordingId, source);
        setRemove(false);
        say(
          "Saved and verified. The recorder original and notes were deleted. Open a new file to continue.",
        );
      } else {
        download(blob, name);
        say(
          "Export ready · " +
            (blob.size / 1e6).toFixed(2) +
            " MB. Review the downloaded video before sharing.",
        );
      }
    } catch (e) {
      say(controller.signal.aborted ? "Export cancelled." : String(e));
    } finally {
      lock(false);
      report(null);
      cancel.current = null;
    }
  }
  const range = (
    label: string,
    value: number,
    min: number,
    max: number,
    update: (t: number) => void,
  ) => (
    <input
      type="range"
      aria-label={label}
      value={value}
      min={min}
      max={max}
      step={1}
      onChange={(e) => update(+e.target.value)}
    />
  );
  return (
    <>
      <div className="bar">
        <b>{p.name}</b>
        <div className="spacer" />
        <button onClick={() => save(data)}>
          <Save />
          Save draft
        </button>
        <button
          title="Includes the entire original video"
          onClick={() =>
            download(bundle(data.project, source), "CapKit.capkit")
          }
        >
          <Package />
          Portable project
        </button>
      </div>
      <video
        ref={video}
        src={url || undefined}
        playsInline
        onLoadedMetadata={() => seek(0)}
        onError={() => say("Video could not be decoded in this browser.")}
      />
      <fieldset disabled={exporting}>
        <div className="bar">
          <Btn
            icon={StepBack}
            label="Back 1/30 second"
            onClick={() => scrub(pos - 33333)}
          />
          <Btn
            icon={playing ? Pause : Play}
            label={playing ? "Pause" : "Play"}
            onClick={() => {
              if (playing) pause();
              else {
                if (pos >= total) seek(0);
                void video.current
                  ?.play()
                  .then(() => play(true))
                  .catch(() => say("Could not start playback."));
              }
            }}
          />
          <Btn
            icon={StepForward}
            label="Forward 1/30 second"
            onClick={() => scrub(pos + 33333)}
          />
          <code>
            {stamp(pos)} / {stamp(total)}
          </code>
          <div className="spacer" />
          <button
            disabled={pos === current.offset || pos === total}
            onClick={() => edit(split(clips, pos))}
          >
            <Scissors />
            Split
          </button>
          <Btn
            icon={Trash2}
            label="Delete current clip"
            disabled={clips.length === 1}
            onClick={() => edit(clips.filter((_, i) => i !== current.index))}
          />
          <Btn
            icon={Undo2}
            label="Undo"
            disabled={!h.past.length}
            onClick={() => edit("undo")}
          />
          <Btn
            icon={Redo2}
            label="Redo"
            disabled={!h.future.length}
            onClick={() => edit("redo")}
          />
          <select
            aria-label="Timeline zoom"
            value={zoom}
            onChange={(e) => scale(+e.target.value)}
          >
            {[1, 2, 4, 8].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </div>
        <div className="rail">
          <div style={{ width: zoom * 100 + "%" }}>
            {range("Playhead", pos, 0, total, scrub)}
            <div className="strip">
              {clips.map((c, i) => (
                <button
                  key={c.start}
                  aria-label={"Clip " + (i + 1)}
                  aria-pressed={i === current.index}
                  style={{ flex: c.end - c.start }}
                  onClick={() => scrub(editedTime(clips, c.start)!)}
                >
                  {stamp(c.end - c.start)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="bar">
          {p.markers.map((t, i) => {
            const time = editedTime(clips, t);
            return time === null ? null : (
              <button key={i} onClick={() => scrub(time)}>
                <Flag />
                {stamp(time)}
              </button>
            );
          })}
        </div>
        <div className="trim">
          <button disabled={pos >= b} onClick={() => left(pos)}>
            Set in
          </button>
          {range("Selection start", a, 0, total, (t) => {
            left(Math.min(t, b - 1));
            scrub(Math.min(t, b - 1));
          })}
          <code>{stamp(a)}</code>
          <button disabled={pos <= a} onClick={() => right(pos)}>
            Set out
          </button>
          {range("Selection end", b, 0, total, (t) => {
            right(Math.max(t, a + 1));
            scrub(Math.max(t, a + 1));
          })}
          <code>{stamp(b)}</code>
        </div>
        <div className="bar">
          <button onClick={() => edit(slice(clips, a, b))}>
            Keep selection
          </button>
          <button
            disabled={a === 0 && b === total}
            onClick={() =>
              edit([...slice(clips, 0, a), ...slice(clips, b, total)])
            }
          >
            Delete selection
          </button>
          <button onClick={() => edit(original(p.duration))}>
            Restore original
          </button>
        </div>
        <QualityPicker
          q={quality}
          pcm={usesPcm(format)}
          change={setQuality}
          seconds={total / 1e6}
        />
        <label className="limit">
          Maximum MB (optional)
          <input
            type="number"
            min="0.01"
            step="0.01"
            placeholder="No limit"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <small>
          Original {(source.size / 1e6).toFixed(1)} MB · Estimated selection{" "}
          {estimate(outputQuality, (b - a) / 1e6).toFixed(1)} MB before size limits.{" "}
          {limit && (Number(limit) * 8000) / (total / 1e6) - outputQuality.audio < 500
            ? "Low bitrate may blur text."
            : ""}
        </small>
        {doc.recordingId && picker && (
          <label className="remove-source">
            <input
              type="checkbox"
              checked={remove}
              onChange={(e) =>
                setRemove(
                  e.target.checked &&
                    confirm(
                      "Delete the complete original and notes after Export all saves a verified copy? Excluded footage will be lost.",
                    ),
                )
              }
            />
            Delete recorder original and notes after verified Export all
          </label>
        )}
        <div className="bar">
          <div className="spacer" />
          <select
            aria-label="Format"
            value={format?.extension}
            onChange={(e) => choose(formats[e.target.selectedIndex])}
          >
            {formats.map((m) => (
              <option key={m.extension} value={m.extension}>
                {m.label}
              </option>
            ))}
          </select>
          <button disabled={!format} onClick={() => output(slice(clips, a, b))}>
            Export selection
          </button>
          <button
            disabled={!format}
            className="export"
            onClick={() => output(clips)}
          >
            <Download />
            Export all
          </button>
        </div>
      </fieldset>
      {exporting && (
        <div className="bar">
          <progress max={1} value={progress ?? 0} />
          {Math.round((progress ?? 0) * 100)}%
          <button onClick={() => cancel.current?.abort()}>Cancel</button>
        </div>
      )}
      <small>
        {format
          ? "Export runs at playback speed. Keep this tab visible. Cuts are approximate."
          : "This browser cannot encode WebM or MP4."}{" "}
        Portable projects contain the complete original.
      </small>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
