import { $, button, say, press } from "./ui.js";
import { stamp, duration, download } from "./video-utils.js";
import { picker as qualityPicker } from "./picker.js";
import { budget, estimate } from "./quality.js";
import { verifiedSave, removeRecording } from "./files.js";
import { recordings } from "./session.js";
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
} from "./timeline.js";
import { library, loadMedia, store } from "./storage.js";
import { render, formats, usesPcm } from "./export.js";

const v = $("video"),
  settings = qualityPicker("exportQuality", estimates);
let doc, url, h, clips, total, pos, a, b, animation, controller;
const format = () => formats[$("format").selectedIndex];
for (const f of formats) $("format").add(new Option(f.label, f.extension));
$("all").disabled = $("selection").disabled = !formats.length;

async function refresh() {
  const saved = await library();
  $("saved").textContent =
    "Saved projects · " +
    (saved.reduce((sum, d) => sum + d.bytes, 0) / 1048576).toFixed(1) +
    " MB";
  $("library").replaceChildren(
    ...saved.map((d) => {
      const row = document.createElement("div");
      row.className = "row";
      const open = button(
        d.project.name + " · " + stamp(lengthOf(d.project.ranges)),
        async () => {
          const source = await loadMedia(d.id);
          if (!source) throw Error("Missing source media.");
          show({ ...d, source });
        },
      );
      const remove = button("Delete saved project", async () => {
        if (!confirm("Delete this saved project and its local media copy?"))
          return;
        await store(d.id);
        if (doc?.id === d.id) show(null);
        await refresh();
      });
      row.append(open, remove);
      return row;
    }),
  );
}
function show(data) {
  pause();
  say("");
  if (url) URL.revokeObjectURL(url);
  v.removeAttribute("src");
  v.load();
  doc = data;
  $("blank").hidden = !!doc;
  $("workspace").hidden = !doc;
  if (!doc) return;
  const p = validate(doc.project);
  $("name").textContent = p.name;
  $("erase").checked = false;
  $("auto").hidden = !doc.recordingId || !window.showSaveFilePicker;
  $("limit").value = "";
  $("zoom").value = 1;
  $("track").style.width = "100%";
  h = { past: [], ranges: p.ranges, future: [] };
  url = URL.createObjectURL(doc.source);
  v.src = url;
  pos = 0;
  timeline();
}
async function load(file, recording = false) {
  if (!file || $("controls").disabled) return;
  $("controls").disabled = true;
  say("Opening…");
  try {
    const id = crypto.randomUUID();
    if (file.name.endsWith(".capkit"))
      return show({ ...(await unpack(file)), id });
    let notes = [],
      elapsed = 0,
      recordingId;
    if (recording) {
      try {
        const meta = await (
          await (
            await recordings()
          ).getFileHandle(file.name.replace(".webm", ".json"))
        ).getFile();
        const data = JSON.parse(await meta.text());
        if (data.complete) recordingId = file.name.slice(0, -5);
        notes = data.notes;
        elapsed = data.elapsed;
      } catch {
        /* Partial recordings can lack a checkpoint. */
      }
    }
    const us = elapsed > 0 ? Math.round(elapsed * 1000) : await duration(file);
    const { ranges, markers } = fromNotes(us, notes);
    const project = validate({
      version: 1,
      duration: us,
      ranges: ranges.length ? ranges : original(us),
      markers,
      mime: file.type || (recording ? "video/webm" : ""),
      name: file.name,
    });
    show({ id, source: file, project, recordingId });
    if (!ranges.length)
      say("Exclusions covered the entire recording. Showing the original.");
  } catch (e) {
    say(e);
  } finally {
    $("controls").disabled = false;
  }
}
$("open").onclick = $("choose").onclick = () => $("file").click();
$("file").onchange = (e) => {
  load(e.target.files[0]);
  e.target.value = "";
};
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => {
  e.preventDefault();
  load(e.dataTransfer.files[0]);
};
$("draft").onclick = async () => {
  try {
    await store(doc.id, { ...doc.project, ranges: clips }, doc.source);
    say("Project saved on this device.");
    await refresh();
  } catch {
    say(
      "Could not save locally. Check free space or download a portable project.",
    );
  }
};
$("bundle").onclick = () =>
  download(
    bundle({ ...doc.project, ranges: clips }, doc.source),
    "CapKit.capkit",
  );
function estimates() {
  const pcm = usesPcm(format()),
    q = settings.value;
  if (pcm) q.audio = 1536;
  settings.show(total / 1e6, q.audio, pcm);
  const limit = $("limit").value;
  $("estimateSelection").textContent =
    "Original " +
    (doc.source.size / 1e6).toFixed(1) +
    " MB · Estimated selection " +
    estimate(q, (b - a) / 1e6).toFixed(1) +
    " MB before size limits." +
    (limit && (limit * 8000) / (total / 1e6) - q.audio < 500
      ? " Low bitrate may blur text."
      : "");
}
$("format").onchange = $("limit").oninput = estimates;
function position(time) {
  pos = Math.max(0, Math.min(total, time));
  $("pos").value = pos;
  $("time").textContent = stamp(pos) + " / " + stamp(total);
  const current = locate(clips, pos);
  const active = $("clips").children[current.index];
  if (active?.getAttribute("aria-pressed") !== "true") {
    for (const child of $("clips").children) press(child, active === child);
  }
  $("split").disabled = pos === current.offset || pos === total;
  $("setIn").disabled = pos >= b;
  $("setOut").disabled = pos <= a;
}
function pause() {
  cancelAnimationFrame(animation);
  v.pause();
  $("play").textContent = "Play";
}
function seek(time) {
  pause();
  position(time);
  v.currentTime = locate(clips, pos).source / 1e6;
}
function play() {
  if ($("play").textContent === "Pause") return pause();
  if (pos === total) seek(0);
  let { index, offset } = locate(clips, pos);
  function resume() {
    v.play().catch((e) => {
      if (e.name !== "AbortError") {
        pause();
        say(e);
      }
    });
  }
  function update() {
    if (!v.seeking) {
      const c = clips[index],
        time = Math.round(v.currentTime * 1e6);
      if (time >= c.end || v.ended) {
        offset += c.end - c.start;
        if (++index === clips.length) {
          pause();
          position(total);
          return;
        }
        if (c.end !== clips[index].start)
          v.currentTime = clips[index].start / 1e6;
        if (v.paused) resume();
        position(offset);
      } else position(offset + Math.max(0, time - c.start));
    }
    animation = requestAnimationFrame(update);
  }
  $("play").textContent = "Pause";
  resume();
  animation = requestAnimationFrame(update);
}
function selection() {
  $("a").value = a;
  $("b").value = b;
  $("in").textContent = stamp(a);
  $("out").textContent = stamp(b);
  $("cut").disabled = !a && b === total;
  position(pos);
  estimates();
}
function timeline() {
  clips = h.ranges;
  total = lengthOf(clips);
  a = 0;
  b = total;
  for (const id of ["pos", "a", "b"]) $(id).max = total;
  $("clips").replaceChildren(
    ...clips.map((c, i) => {
      const el = button(stamp(c.end - c.start), () =>
        seek(editedTime(clips, c.start)),
      );
      el.setAttribute("aria-label", "Clip " + (i + 1));
      el.style.flex = c.end - c.start;
      return el;
    }),
  );
  $("markers").replaceChildren(
    ...doc.project.markers.flatMap((t) => {
      const time = editedTime(clips, t);
      return time === null
        ? []
        : [button("⚑ " + stamp(time), () => seek(time))];
    }),
  );
  $("undo").disabled = !h.past.length;
  $("redo").disabled = !h.future.length;
  $("remove").disabled = clips.length === 1;
  selection();
  seek(pos);
}
function edit(action) {
  h = change(h, action);
  timeline();
  say("");
}
$("play").onclick = play;
v.onerror = () => {
  if (v.hasAttribute("src"))
    say("Unable to decode this video. Try another file.");
};
$("pos").oninput = (e) => seek(+e.target.value);
$("back").onclick = () => seek(pos - 33333);
$("next").onclick = () => seek(pos + 33333);
$("zoom").onchange = (e) =>
  ($("track").style.width = e.target.value * 100 + "%");
$("a").oninput = (e) => {
  a = Math.min(+e.target.value, b - 1);
  seek(a);
  selection();
};
$("b").oninput = (e) => {
  b = Math.max(+e.target.value, a + 1);
  seek(b);
  selection();
};
$("setIn").onclick = () => {
  a = pos;
  selection();
};
$("setOut").onclick = () => {
  b = pos;
  selection();
};
$("split").onclick = () => edit(split(clips, pos));
$("remove").onclick = () =>
  edit(clips.filter((_, i) => i !== locate(clips, pos).index));
$("undo").onclick = () => edit("undo");
$("redo").onclick = () => edit("redo");
$("keep").onclick = () => edit(slice(clips, a, b));
$("cut").onclick = () =>
  edit([...slice(clips, 0, a), ...slice(clips, b, total)]);
$("restore").onclick = () => edit(original(doc.project.duration));
$("erase").onchange = (e) => {
  if (
    e.target.checked &&
    !confirm(
      "Permanently delete the original and notes after Export all saves a verified copy? Excluded footage will be lost.",
    )
  )
    e.target.checked = false;
};
$("all").onclick = () => output(clips);
$("selection").onclick = () => output(slice(clips, a, b));
$("cancel").onclick = () => controller?.abort();
function report(progress) {
  $("bar").value = progress;
  $("percent").textContent = Math.round(progress * 100) + "%";
}
function lock(busy) {
  $("controls").disabled = busy;
  $("progress").hidden = !busy;
  if (busy) $("progress").scrollIntoView({ block: "nearest" });
}
async function output(ranges) {
  pause();
  controller = new AbortController();
  const picker = window.showSaveFilePicker,
    remove = $("erase").checked,
    source = doc.source,
    limit = $("limit").value,
    quality = settings.value;
  const selected = format(),
    outputQuality = usesPcm(selected) ? { ...quality, audio: 1536 } : quality;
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
    const name = "CapKit-edit." + selected.extension;
    const shouldRemove = remove && doc.recordingId && ranges === clips;
    const handle =
      shouldRemove && picker
        ? await picker.call(window, { suggestedName: name })
        : null;
    let blob = await render(
      url,
      ranges,
      selected,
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
          selected,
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
      show(null);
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
    controller = null;
  }
}
refresh().catch(say);
const id = new URLSearchParams(location.search).get("recording");
if (id && /^[a-f0-9-]{36}$/.test(id)) {
  try {
    await load(
      await (await (await recordings()).getFileHandle(id + ".webm")).getFile(),
      true,
    );
  } catch {
    say("Recording missing. Open a downloaded video instead.");
  }
}
