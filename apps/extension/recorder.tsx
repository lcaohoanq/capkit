import { countdown } from "./countdown";
import { expired, lowSpace } from "./storage-policy";
import { identical, removeRecording } from "../../packages/editor/files";
import { QualityPicker, useQuality } from "../../packages/editor/QualityPicker";
import { encoding } from "../../packages/editor/quality";
import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import {
  Monitor,
  Video,
  Camera,
  Pause,
  Play,
  Square,
  Flag,
  Scissors,
  Undo2,
  PictureInPicture2,
  Download,
  Trash2,
  Sun,
  Moon,
  RotateCcw,
} from "lucide-react";
import { Brand, Toggle, IconButton as Button } from "../../packages/ui";
import {
  Session,
  clock,
  recordings,
  listDrafts,
  type Draft,
  type Note,
} from "./session";
import { openMedia } from "./media";
import "../../packages/ui/tokens.css";
import "../playground/style.css";
import "./extension.css";
import "./recorder.css";

type Phase =
  "idle" | "requesting" | "countdown" | "recording" | "paused" | "saving";
const pipAPI = (
  window as Window & {
    documentPictureInPicture?: {
      requestWindow: (size: {
        width: number;
        height: number;
      }) => Promise<Window>;
    };
  }
).documentPictureInPicture;
function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
function Recorder() {
  const [quality, setQuality] = useQuality("recordQuality");
  const [dark, theme] = useState(localStorage.theme !== "light");
  const [camera, setCamera] = useState(false),
    [mic, setMic] = useState(false),
    [audio, setAudio] = useState(false);
  const [seconds, setSeconds] = useState(3);
  const pendingStart = useRef<AbortController | null>(null);
  const [phase, setPhase] = useState<Phase>("idle"),
    [status, say] = useState("");
  const [drafts, list] = useState<Draft[]>([]),
    [selected, choose] = useState<Draft | null>(null),
    [url, preview] = useState("");
  const [now, tick] = useState(0),
    [bytes, size] = useState(0),
    [pip, float] = useState<Window | null>(null);
  const live = useRef<HTMLVideoElement>(null);
  const session = useRef<Session | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const writer = useRef<Worker | null>(null);
  const release = useRef(() => {});
  const active = phase === "paused" || phase === "recording";
  const idle = phase === "idle";
  const current = session.current;
  const notes = current?.notes ?? [];
  const [days, retain] = useState(Number(localStorage.retentionDays) || 0);
  const [space, measure] = useState({ usage: 0, quota: 0 });
  const [duplicates, flag] = useState<string[]>([]);
  const [checking, scan] = useState(false);
  useEffect(() => {
    async function check() {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      measure({ usage, quota });
    }
    void check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [idle]);
  async function compare() {
    scan(true);
    try {
      const dir = await recordings(),
        found: string[] = [];
      for (const [i, d] of drafts.entries()) {
        if (!d.complete || !d.bytes) continue;
        for (const earlier of drafts.slice(0, i)) {
          if (!earlier.complete || earlier.bytes !== d.bytes) continue;
          const get = async (id: string) =>
            (await dir.getFileHandle(id + ".webm")).getFile();
          if (await identical(await get(d.id), await get(earlier.id))) {
            found.push(d.id);
            break;
          }
        }
      }
      flag(found);
      say(found.length + " duplicate recording(s) found. No files removed.");
    } catch {
      say("Duplicate check failed. Refresh the library and retry.");
    } finally {
      scan(false);
    }
  }
  async function refresh(id?: string, cleanup = false) {
    try {
      let all = await listDrafts();
      if (cleanup && days) {
        for (const d of all) if (expired(d, days)) await removeRecording(d.id);
        all = await listDrafts();
      }
      flag((previous) => previous.filter((id) => all.some((d) => d.id === id)));
      if (!id)
        choose((old) => (old && all.some((d) => d.id === old.id) ? old : null));
      list(all);
      if (id) choose(all.find((d) => d.id === id) ?? null);
    } catch {
      say("Cannot access local recordings. Check browser storage settings.");
    }
  }
  useEffect(() => {
    void refresh(undefined, true);
    const focus = () => {
      if (!session.current) void refresh();
    };
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, []);
  useEffect(() => {
    if (!selected) return;
    let objectURL = "",
      cancelled = false;
    recordings()
      .then((dir) => dir.getFileHandle(selected.id + ".webm"))
      .then((handle) => handle.getFile())
      .then((file) => {
        if (cancelled) return;
        objectURL = URL.createObjectURL(file);
        preview(objectURL);
      })
      .catch(() => say("Could not open this recording."));
    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectURL);
      preview("");
    };
  }, [selected]);
  useEffect(() => {
    if (idle) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    const timer = setInterval(() => tick(performance.now()), 250);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", guard);
    };
  }, [idle]);
  useEffect(() => {
    if (!active) pip?.close();
  }, [active, pip]);
  function snapshot() {
    const video = live.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (blob) download(blob, "CapKit-" + Date.now() + ".png");
    });
  }
  function stop() {
    const r = recorder.current;
    if (!r || r.state === "inactive") return;
    session.current?.pause(performance.now());
    setPhase("saving");
    r.stop();
  }
  function toggle() {
    const r = recorder.current,
      s = session.current;
    if (!r || !s) return;
    if (r.state === "recording") {
      r.pause();
      s.pause(performance.now());
      setPhase("paused");
    } else if (r.state === "paused") {
      r.resume();
      s.resume(performance.now());
      setPhase("recording");
    }
    tick(performance.now());
  }
  function note(kind?: Note["kind"]) {
    const s = session.current;
    if (!s) return;
    const time = performance.now();
    if (kind) s.add(kind, time);
    else s.notes.pop();
    writer.current?.postMessage({ id: s.id, session: s.snapshot(time) });
    tick(time);
  }
  useEffect(() => {
    if (phase !== "countdown") return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") pendingStart.current?.abort();
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [phase]);
  useEffect(() => {
    document.title =
      phase === "countdown"
        ? `Starting in ${seconds} · CapKit`
        : active
          ? `${phase === "paused" ? "Paused" : "Recording"} · CapKit`
          : "CapKit Recorder";
  }, [phase, seconds, active]);
  async function start() {
    if (!idle) return;
    setPhase("requesting");
    choose(null);
    say("");
    size(0);
    const id = crypto.randomUUID();
    let ended = false,
      slow = false;
    function finish(error?: string) {
      if (ended) return;
      ended = true;
      const r = recorder.current;
      if (r && r.state !== "inactive") r.stop();
      release.current();
      writer.current?.terminate();
      writer.current = null;
      session.current = null;
      recorder.current = null;
      setPhase("idle");
      say(
        error ??
          (slow
            ? "Recording stopped early because storage was slow. The saved file is available below."
            : "Saved locally. Download the original WebM or save its edit notes."),
      );
      void refresh(id);
    }
    try {
      const media = await openMedia({ camera, mic, audio, quality });
      release.current = media.close;
      const track = media.stream.getVideoTracks()[0];
      if (live.current) live.current.srcObject = media.stream;
      const controller = new AbortController();
      pendingStart.current = controller;
      const cancel = () => controller.abort();
      track.addEventListener("ended", cancel);
      setPhase("countdown");
      const completed = await countdown(controller.signal, setSeconds);
      track.removeEventListener("ended", cancel);
      pendingStart.current = null;
      if (!completed || track.readyState === "ended") {
        if (live.current) live.current.srcObject = null;
        finish("Countdown cancelled. No recording saved.");
        return;
      }
      const s = new Session(id);
      const worker = new Worker("/recording-writer.js");
      writer.current = worker;
      let pending = 0;
      worker.onmessage = ({ data }) => {
        if (data.error) {
          finish(
            "Storage error. " +
              data.error +
              " Check the partial recording below.",
          );
          return;
        }
        pending -= data.ack;
        size(data.bytes);
        if (data.finish) finish();
      };
      worker.onerror = () =>
        finish("Could not write recording data. Check local storage.");
      const r = new MediaRecorder(
        media.stream,
        encoding(
          quality,
          "video/webm",
          media.stream.getAudioTracks().length > 0,
        ),
      );
      recorder.current = r;
      session.current = s;
      r.ondataavailable = (event) => {
        if (ended || !event.data.size) return;
        pending += event.data.size;
        worker.postMessage({
          id: s.id,
          blob: event.data,
          session: s.snapshot(performance.now()),
        });
        if (pending > 32 * 1024 * 1024) {
          slow = true;
          say("Storage is slow. Stopping to protect saved footage.");
          stop();
        }
      };
      r.onstop = () => {
        if (ended) return;
        s.pause(performance.now());
        setPhase("saving");
        release.current();
        worker.postMessage({
          id: s.id,
          session: s.snapshot(performance.now()),
          finish: true,
        });
      };
      r.onerror = () =>
        finish("Recording interrupted. Saved chunks may be recoverable below.");
      track.onended = stop;
      r.start(2000);
      const time = performance.now();
      s.resume(time);
      tick(time);
      setPhase("recording");
      say(
        media.missingAudio
          ? "No source audio was shared. Recording continues without source audio."
          : "Keep this tab open. Each chunk is saved locally.",
      );
    } catch (error) {
      finish(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "Sharing cancelled or permission denied. No recording started."
          : String(error),
      );
    }
  }
  async function detach() {
    if (!pipAPI) return;
    try {
      const win = await pipAPI.requestWindow({ width: 590, height: 110 });
      document
        .querySelectorAll("style,link[rel=stylesheet]")
        .forEach((el) => win.document.head.append(el.cloneNode(true)));
      win.document.body.style.margin = "0";
      win.addEventListener("pagehide", () => float(null), { once: true });
      float(win);
    } catch {
      say("Floating controls unavailable. Use the controls in this tab.");
    }
  }
  async function remove(d: Draft) {
    if (!confirm("Delete this local recording and its notes?")) return;
    try {
      const dir = await recordings();
      await dir.removeEntry(d.id + ".webm");
      await dir.removeEntry(d.id + ".json").catch(() => {});
      if (selected?.id === d.id) choose(null);
      await refresh();
    } catch {
      say("Could not delete the recording. Check whether it is still in use.");
    }
  }
  const controls = (
    <div className="transport">
      <b className={phase === "paused" ? "" : "live"}>
        {phase === "paused" ? "Ⅱ" : "●"} {clock(current?.time(now) ?? 0)}
      </b>
      <Button
        label={phase === "paused" ? "Resume" : "Pause"}
        icon={phase === "paused" ? Play : Pause}
        onClick={toggle}
      />
      <Button label="Save frame as PNG" icon={Camera} onClick={snapshot} />
      <Button label="Add marker" icon={Flag} onClick={() => note("Marker")} />
      <Button
        label="Mark split"
        icon={Scissors}
        onClick={() => note("Split")}
      />
      <Button
        label="Mark last 10 seconds for exclusion"
        icon={RotateCcw}
        onClick={() => note("Exclude")}
      />
      <Button
        label="Undo last note"
        disabled={!notes.length}
        icon={Undo2}
        onClick={() => note()}
      />
      <button className="stop" onClick={stop}>
        <Square />
        Stop
      </button>
    </div>
  );
  const skin = dark ? "dark" : "light";
  return (
    <div className={"recorder " + skin}>
      <div className="row">
        <Brand />
        <span>Recorder</span>
        <div className="spacer" />
        <Button
          icon={dark ? Sun : Moon}
          label="Switch theme"
          onClick={() => {
            localStorage.theme = dark ? "light" : "dark";
            theme(!dark);
          }}
        />
      </div>
      {lowSpace(space.quota, space.usage) && (
        <p role="alert">
          Low browser storage. Save and remove old recordings before storage
          runs out.
        </p>
      )}
      <div className="layout">
        <div className="deck">
          <div
            className="record-preview"
            hidden={idle || phase === "requesting"}
          >
            <video autoPlay muted playsInline ref={live} />
            {phase === "countdown" && (
              <div className="countdown">
                <span role="status">
                  Recording starts in <strong>{seconds}</strong>
                </span>
                <button autoFocus onClick={() => pendingStart.current?.abort()}>
                  Cancel · Esc
                </button>
              </div>
            )}
          </div>
          {idle && selected && url && <video src={url} controls playsInline />}
          {idle && !selected && (
            <div className="standby">
              {camera ? <Video /> : <Monitor />}
              <h2>{camera ? "Camera recording" : "Share a screen"}</h2>
              <p>
                {camera
                  ? "Allow camera access when prompted."
                  : "Choose a browser tab, window or entire display in Chrome’s picker."}
              </p>
            </div>
          )}
          {phase === "requesting" && <p>Waiting for permission…</p>}
          {active && controls}
          {active &&
            pip &&
            createPortal(
              <div className={"recorder floating " + skin}>{controls}</div>,
              pip.document.body,
            )}
          {phase === "saving" && <p>Finishing local file…</p>}
          {idle && selected && (
            <div className="transport">
              <button
                className="export"
                onClick={() =>
                  window.open(
                    "editor.html?recording=" + encodeURIComponent(selected.id),
                    "_blank",
                    "noopener",
                  )
                }
              >
                <Scissors />
                Edit video
              </button>
              <button
                disabled={!url}
                className="export"
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "CapKit-" + selected.started + ".webm";
                  link.click();
                }}
              >
                <Download />
                Original WebM
              </button>
              <button
                onClick={() =>
                  download(
                    new Blob([JSON.stringify(selected, null, 2)], {
                      type: "application/json",
                    }),
                    "CapKit-" + selected.started + ".json",
                  )
                }
              >
                Save notes
              </button>
              <Button
                label="Delete recording"
                icon={Trash2}
                onClick={() => remove(selected)}
              />
            </div>
          )}
          <p role="status">{status}</p>
        </div>
        <div className="deck">
          {idle ? (
            <>
              <h5>Source</h5>
              <div className="tabs">
                <button
                  aria-pressed={!camera}
                  onClick={() => {
                    setCamera(false);
                    choose(null);
                  }}
                >
                  <Monitor />
                  Screen
                </button>
                <button
                  aria-pressed={camera}
                  onClick={() => {
                    setCamera(true);
                    choose(null);
                  }}
                >
                  <Video />
                  Camera
                </button>
              </div>
              <Toggle
                label="Microphone"
                value={mic}
                change={() => setMic(!mic)}
              />
              {!camera && (
                <Toggle
                  label="Source audio"
                  value={audio}
                  change={() => setAudio(!audio)}
                />
              )}
              <small>
                {camera
                  ? "Records the camera on its own."
                  : "Audio availability depends on the selected source. Enable sharing in the picker."}
              </small>
              <QualityPicker
                record
                q={quality}
                change={setQuality}
                hasAudio={mic || (!camera && audio)}
              />
              <small>
                Recording starts 3 seconds after permissions are granted.
              </small>
              <button className="primary" onClick={start}>
                {camera ? "Start camera recording" : "Choose source and record"}
              </button>
            </>
          ) : (
            <>
              <h5>{phase}</h5>
              {phase === "countdown" ? (
                <p>Get ready. Switch to the content you want to record.</p>
              ) : (
                <p>{(bytes / 1048576).toFixed(1)} MB written</p>
              )}
              {active && pipAPI && !pip && (
                <button onClick={detach}>
                  <PictureInPicture2 />
                  Float controls
                </button>
              )}
            </>
          )}
          {(active || selected) && (
            <>
              <h5>Edit notes</h5>
              <small>
                Splits and exclusions are saved as notes. The WebM keeps all
                footage.
              </small>
              {(selected?.notes ?? notes).map((n, i) => (
                <p key={i}>
                  {n.kind} · {n.from !== undefined ? clock(n.from) + " – " : ""}
                  {clock(n.at)}
                </p>
              ))}
            </>
          )}
        </div>
      </div>
      {idle && (
        <>
          <h5>
            On this device ·{" "}
            {(drafts.reduce((sum, d) => sum + (d.bytes ?? 0), 0) / 1e6).toFixed(
              1,
            )}{" "}
            MB of recordings
          </h5>
          <small>
            Estimated browser storage · {(space.usage / 1e6).toFixed(1)} MB used
            · {((space.quota - space.usage) / 1e6).toFixed(1)} MB available
          </small>
          <label className="retention">
            Delete completed recordings on recorder launch
            <select
              value={days}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (
                  n &&
                  !confirm(
                    "On future launches, permanently delete completed recordings and notes older than " +
                      n +
                      " days, including unexported recordings?",
                  )
                )
                  return;
                retain(n);
                localStorage.retentionDays = String(n);
              }}
            >
              <option value={0}>Never</option>
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  After {n} days
                </option>
              ))}
            </select>
          </label>
          {drafts.length > 1 && (
            <button disabled={checking} onClick={compare}>
              {checking ? "Comparing files…" : "Find duplicates"}
            </button>
          )}
          {!drafts.length && <small>No saved recordings yet.</small>}
          {drafts.map((d) => (
            <button
              key={d.id}
              className="draft"
              aria-pressed={selected?.id === d.id}
              onClick={() => {
                choose(d);
                say(
                  d.complete
                    ? ""
                    : "Interrupted recording. Playback may be incomplete.",
                );
              }}
            >
              <Video />
              {new Date(d.started).toLocaleString()}
              {duplicates.includes(d.id) && <b>Duplicate</b>}
              <span>
                {d.complete ? clock(d.elapsed) : "Partial"} ·{" "}
                {((d.bytes ?? 0) / 1048576).toFixed(1)} MB
              </span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Recorder />);
