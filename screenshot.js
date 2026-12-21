import { $, say, press, button } from "./ui.js";
import { crop } from "./geometry.js";
import { download } from "./video-utils.js";
const params = new URLSearchParams(location.search),
  el = $("canvas"),
  edits = [];
let source,
  box,
  inset,
  anchor,
  drag,
  wallpaperImage,
  choice = "",
  frame = false,
  loading = false;
let mode = params.get("mode") === "region" ? "crop" : "number";
async function load() {
  if (params.has("error")) throw Error(params.get("error"));
  const cache = await caches.open("captures"),
    url = "https://capkit.invalid/capture/" + params.get("key");
  const response = await cache.match(url);
  if (!response) throw Error("Screenshot expired. Capture the page again.");
  source = await createImageBitmap(await response.blob());
  await cache.delete(url);
  $("tools").hidden = el.hidden = false;
  draw();
}
function draw() {
  if (!source) return;
  box = edits.findLast((item) => item.kind === "crop")?.box ?? {
    x: 0,
    y: 0,
    w: source.width,
    h: source.height,
  };
  const padding = +$("padding").value,
    radius = +$("radius").value,
    background = $("color").value;
  inset = frame ? padding : 0;
  for (const id of ["crop", "number", "arrow"]) press($(id), mode === id);
  press($("frame"), frame);
  $("settings").hidden = !frame;
  $("undo").disabled = !edits.length;
  $("copy").disabled = $("save").disabled = mode === "crop" || loading;
  for (const b of $("backgrounds").children)
    press(b, frame && b.dataset.url === choice);
  $("backgrounds").firstChild.style.backgroundColor = background;
  const ctx = el.getContext("2d");
  el.width = box.w + inset * 2;
  el.height = box.h + inset * 2;
  ctx.clearRect(0, 0, el.width, el.height);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, el.width, el.height);
  if (frame && wallpaperImage) {
    const img = wallpaperImage;
    const scale = Math.max(el.width / img.width, el.height / img.height);
    const w = img.width * scale,
      h = img.height * scale;
    ctx.drawImage(img, (el.width - w) / 2, (el.height - h) / 2, w, h);
  }
  if (frame) {
    ctx.save();
    ctx.shadowColor = "rgba(12,18,30,.28)";
    ctx.shadowBlur = Math.max(8, padding * 0.3);
    ctx.shadowOffsetY = Math.max(3, padding * 0.1);
    ctx.beginPath();
    ctx.roundRect(inset, inset, box.w, box.h, radius);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(inset, inset, box.w, box.h, radius);
    ctx.clip();
  }
  ctx.drawImage(source, box.x, box.y, box.w, box.h, inset, inset, box.w, box.h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(inset, inset, box.w, box.h);
  ctx.clip();
  const r = Math.max(14, box.w / 90);
  ctx.font = "bold " + r + "px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  edits
    .filter((item) => item.kind === "mark")
    .forEach((m, i) => {
      const x = m.x - box.x + inset,
        y = m.y - box.y + inset;
      ctx.fillStyle = "#25edaa";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#102922";
      ctx.fillText(m.arrow ? "↗" : String(i + 1), x, y);
    });
  ctx.restore();
  if (frame) ctx.restore();
  if (drag && anchor) {
    ctx.translate(inset, inset);
    const { x, y, w, h } = crop(anchor, drag, box.w, box.h);
    ctx.beginPath();
    ctx.rect(0, 0, box.w, box.h);
    ctx.rect(x, y, w, h);
    ctx.fillStyle = "#0008";
    ctx.fill("evenodd");
    ctx.strokeStyle = "#55e4ac";
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
  }
  say(
    loading
      ? "Loading wallpaper…"
      : mode === "crop"
        ? "Drag to crop · Esc cancels"
        : el.width + " × " + el.height + " px · Click to annotate",
  );
}
function select(tool) {
  anchor = drag = null;
  mode = tool;
  draw();
}
for (const id of ["crop", "number", "arrow"])
  $(id).onclick = () =>
    select(id === "crop" && mode === "crop" ? "number" : id);
$("undo").onclick = () => {
  edits.pop();
  draw();
};
$("frame").onclick = () => {
  frame = !frame;
  draw();
};
$("padding").oninput = $("radius").oninput = draw;
$("gallery").onclick = () => {
  $("backgrounds").hidden = !$("backgrounds").hidden;
  $("gallery").setAttribute("aria-expanded", !$("backgrounds").hidden);
};
async function background(url) {
  choice = url;
  frame = true;
  loading = !!url;
  wallpaperImage = null;
  if (+$("padding").value === 0) $("padding").value = 48;
  draw();
  if (!url) return;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (choice === url) {
      wallpaperImage = img;
      loading = false;
      draw();
    }
  } catch {
    if (choice === url) {
      background("");
      say("Cannot open this image. Choose another background.");
    }
  } finally {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }
}
for (const name of [
  "",
  "aurora",
  "iridescent-9",
  "sequoia-blue-orange",
  "sonoma-light",
  "tahoe-dark",
]) {
  const url = name
    ? "wallpapers/" + name + (name === "aurora" ? ".svg" : ".jpg")
    : "";
  const b = button("", () => background(url));
  b.dataset.url = url;
  b.title = name.replaceAll("-", " ") || "Solid color";
  b.setAttribute("aria-label", b.title);
  if (name)
    b.style.backgroundImage = "url(wallpaper-thumbnails/" + name + ".webp)";
  $("backgrounds").append(b);
}
$("color").oninput = () => background("");
$("upload").onclick = () => $("file").click();
$("file").onchange = (e) => {
  const file = e.target.files[0];
  if (file) background(URL.createObjectURL(file));
  e.target.value = "";
};
function point(e) {
  const rect = el.getBoundingClientRect();
  return {
    x: (((e.clientX - rect.left) * el.width) / rect.width - inset) / box.w,
    y: (((e.clientY - rect.top) * el.height) / rect.height - inset) / box.h,
  };
}
el.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  const p = point(e);
  if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
  if (mode === "crop") {
    el.setPointerCapture(e.pointerId);
    anchor = p;
  } else {
    edits.push({
      kind: "mark",
      x: box.x + p.x * box.w,
      y: box.y + p.y * box.h,
      arrow: mode === "arrow",
    });
    draw();
  }
};
el.onpointermove = (e) => {
  if (anchor && e.isPrimary) {
    drag = point(e);
    draw();
  }
};
el.onpointercancel = () => select(mode);
el.onpointerup = (e) => {
  if (!anchor || !e.isPrimary) return;
  const next = crop(anchor, point(e), box.w, box.h);
  if (next.w && next.h) {
    edits.push({
      kind: "crop",
      box: { ...next, x: box.x + next.x, y: box.y + next.y },
    });
    select("number");
  } else select("crop");
};
window.onkeydown = (e) => {
  if (e.key === "Escape") select("number");
};
chrome.runtime.onMessage.addListener((msg, _, reply) => {
  if (msg.action === "crop" && msg.key === params.get("key") && source) {
    select("crop");
    reply(true);
  }
});
async function save(copy) {
  try {
    const blob = await new Promise((resolve) => el.toBlob(resolve));
    if (!blob) throw Error();
    if (copy)
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
    else download(blob, "CapKit-" + Date.now() + ".png");
    say(copy ? "Copied PNG" : "Download requested");
  } catch {
    say("Export failed. Check clipboard access or try a smaller image.");
  }
}
$("save").onclick = () => save(false);
$("copy").onclick = () => save(true);
load().catch(say);
