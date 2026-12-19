import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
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
import { crop } from "./public/geometry.js";
declare const chrome: {
  runtime: { sendMessage: (mode: string) => Promise<boolean> };
};
const params = new URLSearchParams(location.search);
const options = [
  ["visible", "Visible area", "What you see on screen", "V"],
  ["full", "Full page", "The entire scrollable page", "F"],
  ["region", "Select region", "Crop a frozen screenshot", "S"],
];
function Popup() {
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
  const [marks, mark] = useState<(Point & { arrow: boolean })[]>([]),
    [arrow, tool] = useState(false);
  const [bounds, setBounds] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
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
    const el = canvas.current,
      source = image.current;
    if (!el || !source) return;
    const ctx = el.getContext("2d")!;
    el.width = box.w;
    el.height = box.h;
    ctx.drawImage(source, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    const r = Math.max(14, box.w / 90);
    ctx.font = "bold " + r + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    marks.forEach((m, i) => {
      const x = m.x * box.w,
        y = m.y * box.h;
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
  }, [ready, bounds, marks, drag]);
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
            <IconButton
              label="Undo"
              icon={Undo2}
              disabled={!marks.length && !bounds}
              onClick={() =>
                marks.length ? mark(marks.slice(0, -1)) : setBounds(null)
              }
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
          ? "Drag to crop · Esc keeps the full image"
          : message || box.w + " × " + box.h + " px · Click to annotate"}
      </p>
      <canvas
        hidden={!ready}
        ref={canvas}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          say("");
          if (!selecting) {
            mark([...marks, { ...point(e), arrow }]);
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
            setBounds(next);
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
