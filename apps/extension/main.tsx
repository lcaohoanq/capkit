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
  Undo2,
  Download,
  Copy,
  Sun,
  Moon,
} from "lucide-react";
import { Brand, IconButton } from "../../packages/ui";
import "../../packages/ui/tokens.css";
import "../playground/style.css";
import "./extension.css";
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
      documentUrls: string[];
    }) => Promise<{ windowId: number; tabId: number }[]>;
    onMessage: {
      addListener(fn: Listener): void;
      removeListener(fn: Listener): void;
    };
    sendMessage: (mode: string) => Promise<boolean>;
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
function Popup() {
  const [record, setRecord] = useState(false);
  return (
    <>
      <div className="tabs">
        <button aria-pressed={!record} onClick={() => setRecord(false)}>
          <Camera />
          Screenshot
        </button>
        <button aria-pressed={record} onClick={() => setRecord(true)}>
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
        <Screenshot />
      )}
    </>
  );
}
function Screenshot() {
  const [choice, set] = useState(0),
    [message, say] = useState("");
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
            onClick={() => set(i)}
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
      <button className="primary" onClick={start}>
        <Camera />
        Capture screenshot
        <ArrowRight />
      </button>
      <small role="status">
        {message || "Shortcut · Alt + Shift + " + options[choice][3]}
      </small>
    </>
  );
}
type Point = { x: number; y: number };
function Editor() {
  const canvas = useRef<HTMLCanvasElement>(null),
    image = useRef<ImageBitmap | null>(null),
    anchor = useRef<Point | null>(null);
  const [selecting, select] = useState(params.get("mode") === "region"),
    [message, say] = useState("Loading screenshot…"),
    [ready, setReady] = useState(false);
  type Edit =
    | { kind: "crop"; box: ReturnType<typeof crop> }
    | { kind: "mark"; x: number; y: number; arrow: boolean };
  const [edits, edit] = useState<Edit[]>([]);
  const [arrow, tool] = useState(false);
  const [frame, setFrame] = useState(false);
  const [background, setBackground] = useState('#e9edf2');
  const [wallpaper, setWallpaper] = useState<string | null>(null);
  const wallpaperImage = useRef<HTMLImageElement | null>(null);
  const [padding, setPadding] = useState(48);
  const [radius, setRadius] = useState(16);
  const bounds = edits
    .slice()
    .reverse()
    .find((item) => item.kind === "crop")?.box;
  useEffect(() => {
    const listener: Listener = (msg, _, reply) => {
      if (msg.action === "crop" && msg.key === params.get("key")) {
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
      const cache = await caches.open("captures");
      const url = "https://capkit.invalid/capture/" + params.get("key");
      const response = await cache.match(url);
      if (!response) throw Error("Screenshot expired. Capture the page again.");
      image.current = await createImageBitmap(await response.blob());
      setReady(true);
      say("");
      await cache.delete(url);
    }
    load().catch((e) => say(e.message));
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        anchor.current = null;
        update(null);
        select(false);
      }
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);
  const ref = image.current;
  const box = bounds ?? { x: 0, y: 0, w: ref?.width || 1, h: ref?.height || 1 };
  useEffect(() => {
    if (!wallpaper) { wallpaperImage.current = null; return; }
    const img = new Image();
    img.onload = () => { wallpaperImage.current = img; setReady(v => v); };
    img.src = chrome.runtime.getURL(wallpaper);
    return () => { img.onload = null; };
  }, [wallpaper]);
  useEffect(() => {
    const el = canvas.current,
      source = image.current;
    if (!el || !source) return;
    const ctx = el.getContext("2d")!;
    const inset = frame ? padding : 0;
    el.width = box.w + inset * 2;
    el.height = box.h + inset * 2;
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, el.width, el.height);
    if (wallpaperImage.current) {
      const img = wallpaperImage.current;
      const scale = Math.max(el.width / img.width, el.height / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (el.width-w)/2, (el.height-h)/2, w, h);
    }
    if (frame) {
      ctx.save();
      ctx.shadowColor = 'rgba(12,18,30,.28)';
      ctx.shadowBlur = Math.max(8, padding * .3);
      ctx.shadowOffsetY = Math.max(3, padding * .1);
      ctx.beginPath();
      ctx.roundRect(inset, inset, box.w, box.h, radius);
      ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.roundRect(inset, inset, box.w, box.h, radius); ctx.clip();
    }
    ctx.drawImage(source, box.x, box.y, box.w, box.h, inset, inset, box.w, box.h);
    if (frame) ctx.restore();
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
    if (drag && anchor.current) {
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
  }, [ready, bounds, edits, drag, frame, background, wallpaper, padding, radius]);
  function point(e: React.PointerEvent) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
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
                select(!selecting);
                say("");
              }}
            >
              <BoxSelect />
              Crop
            </button>
            <button
              aria-pressed={!arrow && !selecting}
              onClick={() => {
                select(false);
                tool(false);
              }}
            >
              Number
            </button>
            <button
              aria-pressed={arrow && !selecting}
              onClick={() => {
                select(false);
                tool(true);
              }}
            >
              Arrow
            </button>
            <button aria-pressed={frame} onClick={() => setFrame(!frame)}><Frame/>Frame</button>
            <label className="capture-style">Color<input aria-label="Background color" type="color" value={background} onChange={e => {setWallpaper(null);setBackground(e.target.value)}}/></label>
            <label className="capture-style upload-wallpaper"><ImagePlus/><span>Upload</span><input aria-label="Upload a background image" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file){setWallpaper(URL.createObjectURL(file));}e.target.value=''}}/></label>
            <div className="wallpapers" role="group" aria-label="Bundled backgrounds">{['aurora','sunset','ocean','orchid','citrus','rose','glacier','ember'].map(name=><button key={name} aria-label={name+' wallpaper'} aria-pressed={wallpaper===`wallpapers/${name}.svg`} className="wallpaper-swatch" style={{backgroundImage:`url(${chrome.runtime.getURL(`wallpapers/${name}.svg`)})`}} onClick={()=>setWallpaper(`wallpapers/${name}.svg`)}/>)}</div>
            {frame && <><label className="capture-style">Padding<input aria-label="Frame padding" type="range" min="0" max="120" value={padding} onChange={e=>setPadding(+e.target.value)}/></label><label className="capture-style">Corners<input aria-label="Frame corners" type="range" min="0" max="48" value={radius} onChange={e=>setRadius(+e.target.value)}/></label></>}
            <IconButton
              label="Undo"
              icon={Undo2}
              disabled={!edits.length}
              onClick={() => edit(edits.slice(0, -1))}
            />
            <button disabled={selecting} onClick={() => save(true)}>
              <Copy />
              Copy
            </button>
            <button
              className="export"
              disabled={selecting}
              onClick={() => save(false)}
            >
              <Download />
              Save PNG
            </button>
          </>
        )}
      </div>
      <p role="status">
        {selecting && ready
          ? "Drag to crop · Esc cancels"
          : message || box.w + " × " + box.h + " px · Click to annotate"}
      </p>
      <canvas
        hidden={!ready}
        ref={canvas}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          say("");
          if (!selecting) {
            const p = point(e);
            const inset = frame ? padding : 0;
            edit([
              ...edits,
              {
                kind: "mark",
                x: box.x + (p.x * (box.w + inset * 2) - inset),
                y: box.y + (p.y * (box.h + inset * 2) - inset),
                arrow,
              },
            ]);
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          anchor.current = point(e);
        }}
        onPointerMove={(e) => {
          if (anchor.current) update(point(e));
        }}
        onPointerCancel={() => {
          anchor.current = null;
          update(null);
        }}
        onPointerUp={(e) => {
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
