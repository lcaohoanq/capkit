import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Scissors,
  Frame,
  ImagePlus,
  Video,
  Scan,
  ScanLine,
  BoxSelect,
  Camera,
  ArrowRight,
  Check,
  Download,
  Copy,
  Sun,
  Moon,
} from "lucide-react";
import { Brand, IconButton } from "../../packages/ui";
import "../../packages/ui/tokens.css";
import "../playground/style.css";
import "./extension.css";
import { wallpapers } from "../../packages/assets";
import { drawingTools, DrawingUndo, StrokeOptions, type Tool } from "../../packages/ui/drawing";
import { crop } from "./geometry.js";
type Listener = (
  message: { action?: string; key?: string },
  sender: unknown,
  reply: (handled: boolean) => void,
) => void;
declare const chrome: {
  tabs: {
    create: (options: { url: string }) => Promise<unknown>;
    update: (id: number, options: { active: true }) => Promise<unknown>;
  };
  windows: {
    update: (id: number, options: { focused: true }) => Promise<unknown>;
  };
  runtime: {
    getURL: (path: string) => string;
    getContexts: (filter: {
      documentUrls?: string[];
    }) => Promise<{ windowId: number; tabId: number; contextId: string }[]>;
    onMessage: {
      addListener(fn: Listener): void;
      removeListener(fn: Listener): void;
    };
    sendMessage(mode: string): Promise<boolean>;
    sendMessage(request: { action: "copy"; mode: string }): Promise<
      { key: string } | { error: string }
    >;
  };
};
const params = new URLSearchParams(location.search);
const options = [
  ["visible", "Visible area", "What you see on screen", "V"],
  ["full", "Full page", "The entire scrollable page", "F"],
  ["region", "Select region", "Crop a frozen screenshot", "S"],
];
async function openRecorder() {
  const url = chrome.runtime.getURL("recorder.html");
  const [existing] = await chrome.runtime.getContexts({ documentUrls: [url] });
  if (existing) {
    await chrome.tabs.update(existing.tabId, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else await chrome.tabs.create({ url });
  window.close();
}
async function takeScreenshot(key: string) {
  const cache = await caches.open("captures");
  const url = "https://capkit.invalid/capture/" + key;
  const response = await cache.match(url);
  if (!response) throw Error("Screenshot expired. Capture the page again.");
  try {
    return await response.blob();
  } finally {
    await cache.delete(url);
  }
}

async function cleanAbandonedCopies() {
  const cache = await caches.open("captures");
  // Snapshot keys first so a newly opened popup cannot lose its pending copy.
  const requests = await cache.keys();
  const contexts = await chrome.runtime.getContexts({});
  const live = new Set(contexts.map(context => context.contextId));
  for (const request of requests) {
    const owners = new URL(request.url).searchParams.getAll("copy");
    if (owners.length && !owners.some(id => live.has(id))) await cache.delete(request);
  }
}

function Popup() {
  useEffect(() => {
    void cleanAbandonedCopies().catch(console.warn);
  }, []);
  const [record, setRecord] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="tabs">
        <button aria-pressed={!record} onClick={() => setRecord(false)}>
          <Camera />
          Screenshot
        </button>
        <button disabled={busy} aria-pressed={record} onClick={() => setRecord(true)}>
          <Video />
          Record
        </button>
      </div>
      {record ? (
        <>
          <h5>Video recording</h5>
          <p>
            Record a tab, window, screen or camera. Your recordings stay on this
            device.
          </p>
          <button className="primary" onClick={openRecorder}>
            <Video />
            Open recorder
            <ArrowRight />
          </button>
          <small>Keep the recorder tab open while recording.</small>
          <button
            className="w-full"
            onClick={() =>
              chrome.tabs.create({ url: chrome.runtime.getURL("editor.html") })
            }
          >
            <Scissors />
            Edit a local video
          </button>
        </>
      ) : (
        <Screenshot busy={busy} setBusy={setBusy} />
      )}
    </>
  );
}
function Screenshot({ busy, setBusy }: {
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [choice, set] = useState(0),
    [message, say] = useState("");
  const mode = options[choice][0];
  async function copy() {
    setBusy(true);
    say("Capturing… Keep this popup open.");
    let failure = "";
    // Start the clipboard write on the click, even if stitching takes several seconds.
    const png = async () => {
      try {
        const result = await chrome.runtime.sendMessage({ action: "copy", mode });
        if ("error" in result) throw Error(result.error);
        return await takeScreenshot(result.key);
      } catch (error) {
        failure = error instanceof Error ? error.message : "Capture failed.";
        throw error;
      }
    };
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png() })]);
      say("Copied PNG to clipboard.");
      window.setTimeout(() => window.close(), 600);
    } catch {
      say(failure || "Couldn’t copy. Check clipboard access or use Capture & edit.");
      setBusy(false);
    }
  }
  async function start() {
    try {
      if (await chrome.runtime.sendMessage(options[choice][0])) window.close();
      else say("Capture in progress. Please wait.");
    } catch {
      say("Reload the extension and try again.");
    }
  }
  return (
    <>
      <h5>Capture mode</h5>
      {options.map(([mode, title, desc, key], i) => {
        const Icon = [Scan, ScanLine, BoxSelect][i];
        return (
          <button
            className="choice"
            title={"Alt + Shift + " + key}
            key={mode}
            aria-pressed={choice === i}
            disabled={busy}
            onClick={() => {
              set(i);
              say("");
            }}
          >
            <Icon />
            <span>
              {title}
              <small>{desc}</small>
            </span>
            <i>{choice === i && <Check />}</i>
          </button>
        );
      })}
      {mode !== "region" && (
        <button className="primary" disabled={busy} onClick={copy}>
          <Copy />
          Capture &amp; copy
        </button>
      )}
      <button
        className={mode === "region" ? "primary" : "w-full"}
        disabled={busy}
        onClick={start}
      >
        <Camera />
        Capture &amp; edit
        <ArrowRight />
      </button>
      <small role="status">
        {message || "Capture & edit · Alt + Shift + " + options[choice][3]}
      </small>
    </>
  );
}
type Point = { x: number; y: number };
type Stroke = {
  kind: "Pen" | "Rectangle";
  start: Point;
  end: Point;
  path: string;
  color: string;
  width: number;
};

function extend(stroke: Stroke, end: Point): Stroke {
  const { start, path, kind } = stroke;
  return {
    ...stroke, end,
    path: kind === "Pen"
      ? path + " L" + end.x + " " + end.y
      : `M${start.x} ${start.y} H${end.x} V${end.y} H${start.x} Z`,
  };
}

function Editor() {
  const canvas = useRef<HTMLCanvasElement>(null),
    image = useRef<ImageBitmap | null>(null),
    anchor = useRef<Point | null>(null);
  const [selecting, select] = useState(params.get("mode") === "region"),
    [message, say] = useState("Loading screenshot…"),
    [ready, setReady] = useState(false);
  type Edit =
    | Stroke
    | { kind: "crop"; box: ReturnType<typeof crop> }
    | { kind: "mark"; x: number; y: number; arrow: boolean };
  const [edits, edit] = useState<Edit[]>([]);
  const [tool, pick] = useState<Tool>("Number");
  const [color, tint] = useState("#55e4ac");
  const [width, resize] = useState(5);
  const [draft, preview] = useState<Stroke | null>(null);
  const drawing = !selecting && (tool === "Pen" || tool === "Rectangle");
  function cancelGesture() {
    anchor.current = null;
    update(null);
    preview(null);
  }
  const [frame, setFrame] = useState(false);
  const [background, setBackground] = useState("#e9edf2");
  const [wallpaper, setWallpaper] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{
    url: string;
    image: HTMLImageElement;
  } | null>(null);
  const wallpaperImage = loaded?.url === wallpaper ? loaded.image : null;
  const [gallery, showGallery] = useState(false);
  const pending = frame && !!wallpaper && !wallpaperImage;
  function chooseWallpaper(url: string | null) {
    setWallpaper(url);
    setFrame(true);
    setPadding((value) => value || 48);
    say("");
  }
  const [padding, setPadding] = useState(48);
  const [radius, setRadius] = useState(16);
  const bounds = edits
    .slice()
    .reverse()
    .find((item) => item.kind === "crop")?.box;
  useEffect(() => {
    const listener: Listener = (msg, _, reply) => {
      if (msg.action === "crop" && msg.key === params.get("key")) {
        cancelGesture();
        select(true);
        say("");
        reply(true);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);
  const [drag, update] = useState<Point | null>(null);
  useEffect(() => {
    async function load() {
      image.current = await createImageBitmap(await takeScreenshot(params.get("key")!));
      setReady(true);
      say("");
    }
    load().catch((e) => say(e.message));
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        cancelGesture();
        select(false);
      }
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);
  const inset = frame ? padding : 0;
  const ref = image.current;
  const box = bounds ?? { x: 0, y: 0, w: ref?.width || 1, h: ref?.height || 1 };
  const ratio = (box.w + 2 * inset) / (box.h + 2 * inset);
  useEffect(() => {
    if (!wallpaper) {
      setLoaded(null);
      return;
    }
    const img = new Image();
    img.onload = () => setLoaded({ url: wallpaper, image: img });
    img.onerror = () => {
      setWallpaper(null);
      say("Unable to load this background. Choose another image.");
    };
    img.src = wallpaper;
    return () => {
      img.onload = null;
      img.onerror = null;
      if (wallpaper.startsWith("blob:")) URL.revokeObjectURL(wallpaper);
    };
  }, [wallpaper]);
  useEffect(() => {
    const el = canvas.current,
      source = image.current;
    if (!el || !source) return;
    const ctx = el.getContext("2d")!;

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
    ctx.drawImage(
      source,
      box.x,
      box.y,
      box.w,
      box.h,
      inset,
      inset,
      box.w,
      box.h,
    );
    ctx.save();
    ctx.beginPath();
    ctx.rect(inset, inset, box.w, box.h);
    ctx.clip();
    const r = Math.max(14, box.w / 90);
    ctx.font = "bold " + r + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Keep edits in source pixels so cropping and framing never move them.
    ctx.translate(inset - box.x, inset - box.y);
    let number = 0;
    for (const m of edits) {
      if (m.kind === "crop") continue;
      if (m.kind === "mark") {
        ctx.fillStyle = "#25edaa";
        ctx.beginPath();
        ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#102922";
        ctx.fillText(m.arrow ? "↗" : String(++number), m.x, m.y);
      } else {
        ctx.strokeStyle = m.color;
        ctx.lineWidth = m.width;
        ctx.lineJoin = ctx.lineCap = "round";
        ctx.stroke(new Path2D(m.path));
      }
    }
    ctx.restore();
    if (frame) ctx.restore();
    if (drag && anchor.current) {
      ctx.translate(inset, inset);
      const { x, y, w, h } = crop(anchor.current, drag, box.w, box.h);
      ctx.beginPath();
      ctx.rect(0, 0, box.w, box.h);
      ctx.rect(x, y, w, h);
      ctx.fillStyle = "#0008";
      ctx.fill("evenodd");
      ctx.strokeStyle = "#55e4ac";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, y, w, h);
    }
  }, [
    ready,
    bounds,
    edits,
    drag,
    frame,
    background,
    wallpaperImage,
    padding,
    radius,
  ]);
  function point(e: React.PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x:
        (((e.clientX - rect.left) / rect.width) * (box.w + 2 * inset) - inset) /
        box.w,
      y:
        (((e.clientY - rect.top) / rect.height) * (box.h + 2 * inset) - inset) /
        box.h,
    };
  }
  function sourcePoint(p: Point) {
    return {
      x: box.x + Math.max(0, Math.min(1, p.x)) * box.w,
      y: box.y + Math.max(0, Math.min(1, p.y)) * box.h,
    };
  }
  async function save(copy: boolean) {
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.current!.toBlob((b) => (b ? resolve(b) : reject())),
      );
      if (copy)
        await navigator.clipboard.write([
          new ClipboardItem({ "image/png": blob }),
        ]);
      else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "CapKit-" + Date.now() + ".png";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
      say(copy ? "Copied PNG" : "Download requested");
    } catch {
      say("Export failed. Check clipboard access or try a smaller image.");
    }
  }
  return (
    <>
      <div className="tools">
        {ready && (
          <>
            <button
              aria-pressed={selecting}
              onClick={() => {
                cancelGesture();
                select(!selecting);
                say("");
              }}
            >
              <BoxSelect />
              Crop
            </button>
            {drawingTools.map(([name, Icon]) => (
              <button key={name} aria-pressed={!selecting && tool === name}
                onClick={() => {
                  cancelGesture();
                  select(false);
                  pick(name);
                  say("");
                }}>
                <Icon />
                {name}
              </button>
            ))}
            <button aria-pressed={frame} onClick={() => setFrame(!frame)}>
              <Frame />
              Frame
            </button>
            <label className="capture-style">
              Color
              <input
                aria-label="Background color"
                type="color"
                value={background}
                onChange={(e) => {
                  chooseWallpaper(null);
                  setBackground(e.target.value);
                }}
              />
            </label>
            <label className="capture-style upload-wallpaper">
              <ImagePlus />
              <span>Upload</span>
              <input
                aria-label="Upload a background image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    chooseWallpaper(URL.createObjectURL(file));
                  }
                  e.target.value = "";
                }}
              />
            </label>
            <button
              aria-expanded={gallery}
              aria-controls="backgrounds"
              onClick={() => showGallery(!gallery)}
            >
              Wallpapers
            </button>
            {frame && (
              <>
                <label className="capture-style">
                  Padding
                  <input
                    aria-label="Frame padding"
                    type="range"
                    min="0"
                    max="120"
                    value={padding}
                    onChange={(e) => setPadding(+e.target.value)}
                  />
                </label>
                <label className="capture-style">
                  Corners
                  <input
                    aria-label="Frame corners"
                    type="range"
                    min="0"
                    max="48"
                    value={radius}
                    onChange={(e) => setRadius(+e.target.value)}
                  />
                </label>
              </>
            )}
            <DrawingUndo
              disabled={!edits.length && !draft && !drag}
              onClick={() => {
                if (draft || anchor.current) cancelGesture();
                else edit(history => history.slice(0, -1));
              }}
            />
            <button disabled={selecting || pending} onClick={() => save(true)}>
              <Copy />
              Copy
            </button>
            <button
              className="export"
              disabled={selecting || pending}
              onClick={() => save(false)}
            >
              <Download />
              Save PNG
            </button>
          </>
        )}
      </div>
      {ready && drawing && (
        <StrokeOptions color={color} tint={tint} width={width} resize={resize} />
      )}
      {ready && gallery && (
        <div
          className="wallpapers"
          id="backgrounds"
          role="group"
          aria-label="Bundled backgrounds"
        >
          <button
            className="wallpaper-swatch"
            title="Solid color"
            aria-label="Solid color"
            aria-pressed={frame && !wallpaper}
            style={{ backgroundColor: background }}
            onClick={() => chooseWallpaper(null)}
          >
            {frame && !wallpaper && <Check />}
          </button>
          {wallpapers.map(({ title, url, thumbnail }) => {
            const active = frame && wallpaper === url;
            return (
              <button
                key={url}
                title={title}
                aria-label={title}
                aria-pressed={active}
                className="wallpaper-swatch"
                onClick={() => chooseWallpaper(url)}
              >
                <img src={thumbnail} loading="lazy" alt="" />
                {active && <Check />}
              </button>
            );
          })}
        </div>
      )}
      <p role="status">
        {selecting && ready
          ? "Drag to crop · Esc cancels"
          : pending
            ? "Loading wallpaper…"
            : message ||
              box.w +
                2 * inset +
                " × " +
                (box.h + 2 * inset) +
                " px · " +
                (drawing ? (tool === "Pen" ? "Drag to draw freehand" : "Drag to draw a rectangle") +
                  " · Esc cancels" : "Click to annotate")}
      </p>
      <div className="capture-surface" hidden={!ready}>
        <canvas
          ref={canvas}
          style={{ width: `min(100cqw, ${100 * ratio}cqh)` }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            say("");
            const p = point(e);
            if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
            const start = sourcePoint(p);
            if (selecting) {
              anchor.current = p;
            } else if (tool === "Pen" || tool === "Rectangle") {
              preview({
                kind: tool, start, end: start, color, width,
                path: `M${start.x} ${start.y}`,
              });
            } else {
              edit([...edits, { kind: "mark", ...start, arrow: tool === "Arrow" }]);
              return;
            }
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            if (anchor.current) update(point(e));
            if (draft) preview(extend(draft, sourcePoint(point(e))));
          }}
          onLostPointerCapture={cancelGesture}
          onPointerCancel={cancelGesture}
          onPointerUp={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            if (draft) {
              const stroke = extend(draft, sourcePoint(point(e)));
              const { start, end } = stroke;
              if (stroke.kind === "Pen" || (start.x !== end.x && start.y !== end.y))
                edit([...edits, stroke]);
              preview(null);
              return;
            }
            if (!anchor.current) return;
            const next = crop(anchor.current, point(e), box.w, box.h);
            anchor.current = null;
            update(null);
            if (next.w && next.h) {
              edit([
                ...edits,
                {
                  kind: "crop",
                  box: { ...next, x: box.x + next.x, y: box.y + next.y },
                },
              ]);
              select(false);
            }
          }}
        />
        {draft && (
          <svg className="scene stroke-preview" aria-hidden="true"
            viewBox={`${box.x - inset} ${box.y - inset} ${box.w + 2 * inset} ${box.h + 2 * inset}`}>
            <clipPath id="shot">
              <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={frame ? radius : 0} />
            </clipPath>
            <path clipPath="url(#shot)" d={draft.path} stroke={draft.color}
              strokeWidth={draft.width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </svg>
        )}
      </div>
    </>
  );
}
function App() {
  const [dark, set] = useState(localStorage.theme !== "light");
  return (
    <div
      className={
        (dark ? "dark " : "light ") + (location.search ? "editor" : "popup")
      }
    >
      <div className="row">
        <Brand />
        <div className="spacer" />
        <IconButton
          label="Switch theme"
          icon={dark ? Sun : Moon}
          onClick={() => {
            localStorage.theme = dark ? "light" : "dark";
            set(!dark);
          }}
        />
      </div>
      {params.has("error") ? (
        <p role="alert">Capture failed. {params.get("error")}</p>
      ) : location.search ? (
        <Editor />
      ) : (
        <Popup />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
