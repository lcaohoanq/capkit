import { $, say, button, press } from "./ui.js";
import { download } from "./video-utils.js";
import { countdown } from "./countdown.js";
import { expired, lowSpace } from "./storage-policy.js";
import { identical, removeRecording } from "./files.js";
import { picker } from "./picker.js";
import { encoding } from "./quality.js";
import { Session, clock, recordings, listDrafts } from "./session.js";
import { openMedia } from "./media.js";
const live = $("preview"),
  transport = $("transport"),
  qualityPicker = picker("recordQuality", options);
let camera = false,
  phase = "idle",
  selected,
  url,
  session,
  recorder,
  writer,
  pendingStart,
  pip,
  timer;
let drafts = [],
  days = Number(localStorage.retentionDays) || 0;
const duplicates = new Set();
function options() {
  press($("screen"), !camera);
  press($("camera"), camera);
  $("share").hidden = camera;
  $("start").textContent = camera
    ? "Start camera recording"
    : "Choose source and record";
  $("hint").textContent = camera
    ? "Records the camera on its own."
    : "Enable audio in the browser picker when available.";
  $("intro").querySelector("h1").textContent = camera
    ? "Camera recording"
    : "Share a screen";
  $("intro").querySelector("p").textContent = camera
    ? "Allow camera access when prompted."
    : "Choose a tab, window or entire display in Chrome’s picker.";
  qualityPicker.show(
    60,
    $("mic").checked || (!camera && $("audio").checked)
      ? qualityPicker.value.audio
      : 0,
  );
}
$("screen").onclick = () => {
  camera = false;
  options();
};
$("camera").onclick = () => {
  camera = true;
  options();
};
$("mic").onchange = $("audio").onchange = options;
options();
function tick() {
  if (!session) return;
  transport.querySelector("#timer").textContent =
    (phase === "paused" ? "Ⅱ " : "● ") + clock(session.time(performance.now()));
  transport
    .querySelector("#timer")
    .classList.toggle("live", phase === "recording");
}
function setPhase(next) {
  phase = next;
  const active = phase === "recording" || phase === "paused",
    idle = phase === "idle";
  $("setup").hidden = !idle;
  $("library").disabled = !idle;
  $("session").hidden = idle;
  $("count").hidden = phase !== "countdown";
  $("phase").textContent =
    {
      requesting: "Waiting for permission…",
      countdown: "Get ready",
      saving: "Finishing local file…",
      recording: "Recording",
      paused: "Paused",
    }[phase] || "";
  document.title = idle
    ? "CapKit Recorder"
    : $("phase").textContent + " · CapKit";
  $("intro").hidden = !idle || !!selected;
  live.hidden = !selected && (idle || phase === "requesting");
  $("actions").hidden = !idle || !selected;
  transport.querySelector("#pause").textContent =
    phase === "paused" ? "Resume" : "Pause";
  $("float").hidden = !active || !window.documentPictureInPicture;
  transport.hidden = !active;
  if (!active) pip?.close();
  clearInterval(timer);
  if (active) {
    tick();
    timer = setInterval(tick, 250);
  }
}
function notes(items) {
  transport.querySelector("#undo").disabled = !items.length;
  $("notes").replaceChildren(
    ...items.map((n) => {
      const p = document.createElement("p");
      p.textContent =
        n.kind +
        " · " +
        (n.from === undefined ? "" : clock(n.from) + " – ") +
        clock(n.at);
      return p;
    }),
  );
}
function choose(d, file) {
  selected = d;
  for (const item of $("list").querySelectorAll("button"))
    press(item, item.dataset.id === d?.id);
  $("edit").disabled = $("original").disabled = !d?.bytes;
  if (url) URL.revokeObjectURL(url);
  live.pause();
  live.removeAttribute("src");
  live.srcObject = null;
  live.load();
  live.controls = !!d;
  live.muted = !d;
  if (d) {
    url = URL.createObjectURL(file);
    live.src = url;
    if (!d.complete) say("Interrupted recording. Playback may be incomplete.");
  }
  notes(d?.notes ?? []);
  setPhase("idle");
}
async function get(id) {
  return (await (await recordings()).getFileHandle(id + ".webm")).getFile();
}
async function show(d) {
  const file = await get(d.id);
  if (phase === "idle") choose(d, file);
}
async function space() {
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  $("space").textContent =
    (lowSpace(quota, usage) ? "Low storage. " : "") +
    "Estimated browser storage · " +
    (usage / 1e6).toFixed(1) +
    " MB used · " +
    ((quota - usage) / 1e6).toFixed(0) +
    " MB available";
}
async function refresh(id, cleanup = false) {
  try {
    drafts = await listDrafts();
    if (cleanup && days) {
      for (const d of drafts) if (expired(d, days)) await removeRecording(d.id);
      drafts = await listDrafts();
    }
    if (selected && !drafts.some((d) => d.id === selected.id)) choose(null);
    $("recordings").textContent =
      "On this device · " +
      (drafts.reduce((sum, d) => sum + d.bytes, 0) / 1e6).toFixed(1) +
      " MB of recordings";
    $("list").replaceChildren(
      ...drafts.map((d) => {
        const b = button(
          new Date(d.started).toLocaleString() +
            " · " +
            clock(d.elapsed) +
            " · " +
            (d.bytes / 1e6).toFixed(2) +
            " MB" +
            (d.complete ? "" : " · Partial") +
            (duplicates.has(d.id) ? " · Duplicate" : ""),
          () => show(d),
        );
        b.dataset.id = d.id;
        press(b, selected?.id === d.id);
        return b;
      }),
    );
    if (!drafts.length) $("list").textContent = "No saved recordings yet.";
    const current = drafts.find((d) => d.id === id);
    if (current?.bytes) await show(current);
    await space();
  } catch (e) {
    say("Cannot access local recordings. " + e.message);
  }
}
$("days").value = days;
$("days").onchange = (e) => {
  const next = +e.target.value;
  if (
    !next ||
    confirm(
      "On future launches permanently delete completed recordings and notes older than " +
        next +
        " days, including unexported recordings?",
    )
  )
    days = next;
  e.target.value = days;
  localStorage.retentionDays = days;
};
$("duplicates").onclick = async () => {
  $("duplicates").disabled = true;
  try {
    duplicates.clear();
    for (const [index, d] of drafts.entries()) {
      if (!d.complete || !d.bytes) continue;
      for (const earlier of drafts.slice(0, index)) {
        if (
          earlier.complete &&
          earlier.bytes === d.bytes &&
          (await identical(await get(d.id), await get(earlier.id)))
        ) {
          duplicates.add(d.id);
          break;
        }
      }
    }
    say(duplicates.size + " duplicate recording(s) found. No files removed.");
    await refresh();
  } catch (e) {
    say(e);
  } finally {
    $("duplicates").disabled = false;
  }
};
$("refresh").onclick = () => refresh();
$("edit").onclick = () =>
  chrome.tabs.create({
    url: "editor.html?recording=" + encodeURIComponent(selected.id),
  });
$("original").onclick = async () => {
  try {
    download(await get(selected.id), "CapKit-" + selected.started + ".webm");
  } catch (e) {
    say(e);
  }
};
$("sidecar").onclick = () =>
  download(
    new Blob([JSON.stringify(selected, null, 2)], { type: "application/json" }),
    "CapKit-" + selected.started + ".json",
  );
$("delete").onclick = async () => {
  if (!confirm("Delete this local recording and its notes?")) return;
  try {
    await removeRecording(selected.id);
    choose(null);
    await refresh();
  } catch (e) {
    say(e);
  }
};
function stop() {
  if (!recorder || recorder.state === "inactive") return;
  session.pause(performance.now());
  setPhase("saving");
  recorder.stop();
}
$("stop").onclick = stop;
transport.querySelector("#pause").onclick = () => {
  if (recorder.state === "recording") {
    recorder.pause();
    session.pause(performance.now());
    setPhase("paused");
  } else if (recorder.state === "paused") {
    recorder.resume();
    session.resume(performance.now());
    setPhase("recording");
  }
};
$("snapshot").onclick = () => {
  if (!live.videoWidth) return;
  const canvas = document.createElement("canvas");
  canvas.width = live.videoWidth;
  canvas.height = live.videoHeight;
  canvas.getContext("2d").drawImage(live, 0, 0);
  canvas.toBlob((blob) =>
    blob
      ? download(blob, "CapKit-" + Date.now() + ".png")
      : say("Frame unavailable."),
  );
};
function note(kind) {
  const time = performance.now();
  if (kind) session.add(kind, time);
  else session.notes.pop();
  writer.postMessage({ id: session.id, session: session.snapshot(time) });
  notes(session.notes);
}
for (const b of transport.querySelectorAll("[data-note]"))
  b.onclick = () => note(b.dataset.note);
transport.querySelector("#undo").onclick = () => note();
$("cancel").onclick = () => pendingStart?.abort();
window.onkeydown = (e) => {
  if (e.key === "Escape") pendingStart?.abort();
};
window.onbeforeunload = (e) => {
  if (phase !== "idle") {
    e.preventDefault();
    e.returnValue = true;
  }
};
$("float").onclick = async () => {
  try {
    if (pip) return pip.focus();
    const win = await documentPictureInPicture.requestWindow({
      width: 680,
      height: 126,
    });
    if (transport.hidden) {
      win.close();
      return;
    }
    pip = win;
    win.document.head.append(
      document.querySelector("link[rel=stylesheet]").cloneNode(),
    );
    win.document.documentElement.className = document.documentElement.className;
    win.document.body.append(transport);
    win.addEventListener(
      "pagehide",
      () => {
        $("actions").before(transport);
        pip = null;
      },
      { once: true },
    );
  } catch {
    say("Floating controls unavailable. Use the controls in this tab.");
  }
};
async function start() {
  if (phase !== "idle") return;
  const quality = qualityPicker.value,
    mic = $("mic").checked,
    audio = !camera && $("audio").checked;
  let release = () => {};
  choose(null);
  setPhase("requesting");
  say("");
  $("size").textContent = "";
  const id = crypto.randomUUID();
  let ended = false,
    slow = false;
  function finish(error) {
    if (ended) return;
    ended = true;
    const r = recorder;
    if (r && r.state !== "inactive") r.stop();
    release();
    live.srcObject = null;
    writer?.terminate();
    writer = null;
    session = null;
    recorder = null;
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
    release = media.close;
    const track = media.stream.getVideoTracks()[0];
    live.srcObject = media.stream;
    live.play().catch((e) => {
      if (e.name !== "AbortError") say(e);
    });
    const controller = new AbortController();
    pendingStart = controller;
    const cancel = () => controller.abort();
    track.addEventListener("ended", cancel);
    setPhase("countdown");
    const completed = await countdown(controller.signal, (n) => {
      $("seconds").textContent = n;
      document.title = "Starting in " + n + " · CapKit";
      $("cancel").focus();
    });
    track.removeEventListener("ended", cancel);
    pendingStart = null;
    if (!completed || track.readyState === "ended") {
      live.srcObject = null;
      finish("Countdown cancelled. No recording saved.");
      return;
    }
    const s = new Session(id);
    const worker = new Worker("/recording-writer.js");
    writer = worker;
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
      $("size").textContent = (data.bytes / 1e6).toFixed(2) + " MB saved";
      if (data.finish) finish();
    };
    worker.onerror = () =>
      finish("Could not write recording data. Check local storage.");
    const r = new MediaRecorder(
      media.stream,
      encoding(quality, "video/webm", media.stream.getAudioTracks().length > 0),
    );
    recorder = r;
    session = s;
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
      release();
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
$("start").onclick = start;
window.onfocus = () => {
  if (phase === "idle") refresh();
};
refresh(null, true);
setInterval(() => space().catch(say), 30000);
