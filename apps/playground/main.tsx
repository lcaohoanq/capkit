import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  AppWindow,
  SlidersHorizontal,
  Image,
  Film,
  FolderOpen,
  Settings,
  Palette,
  Blocks,
  Sun,
  Moon,
  RotateCcw,
  Maximize,
  Minimize,
  Camera,
  Video,
  Scan,
  ScanLine,
  Monitor,
  ArrowRight,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Flag,
  Undo2,
  Scissors,
  Trash2,
  Redo2,
  Download,
  Menu,
  Check,
  History,
  PanelTop,
  ArrowUpRight,
  BoxSelect,
  X,
  Smartphone,
} from "lucide-react";
import { Brand, IconButton as Btn, Toggle } from "../../packages/ui";
import { Scene } from "./Scene";
import "../../packages/ui/tokens.css";
import "./style.css";
export const pages = [
  "Extension popup",
  "Recording toolbar",
  "Image editor",
  "Video editor",
  "Library",
  "Settings",
  "Design tokens",
  "Components",
];
const icons = [
  AppWindow,
  SlidersHorizontal,
  Image,
  Film,
  FolderOpen,
  Settings,
  Palette,
  Blocks,
];
const clock = (s: number) =>
  [Math.floor(s / 60), s % 60].map((v) => String(v).padStart(2, "0")).join(":");
function Studio() {
  const [page, set] = useState(0),
    [dark, theme] = useState(false),
    [wide, expand] = useState(false),
    [mobile, size] = useState(false),
    [open, menu] = useState(false),
    [key, reset] = useState(0);
  function go(i: number) {
    set(i);
    menu(false);
  }
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        expand(false);
        menu(false);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  return (
    <div
      className={
        "studio " +
        (dark ? "dark " : "light ") +
        (wide ? "wide " : "") +
        (open ? "open" : "")
      }
    >
      <aside>
        <div className="row justify-between">
          <Brand />
          <Btn icon={X} label="Close menu" onClick={() => menu(false)} />
        </div>
        {pages.map((name, i) => {
          const Icon = icons[i];
          return (
            <React.Fragment key={name}>
              {[0, 6].includes(i) && <h5>{i ? "Foundations" : "Screens"}</h5>}
              <button
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <Icon />
                {name}
              </button>
            </React.Fragment>
          );
        })}
        <footer>
          <span className="dot" /> Design Studio <small>v0.0</small>
        </footer>
      </aside>
      <main>
        <header>
          <button
            className="menu"
            aria-label="Open menu"
            onClick={() => menu(true)}
          >
            <Menu />
          </button>
          <span className="crumb">Design Studio　 / </span>
          <b>{pages[page]}</b>
          <div className="spacer" />
          <Btn
            icon={dark ? Sun : Moon}
            label="Switch theme"
            onClick={() => theme(!dark)}
          />
          <div className="divider" />
          <Btn
            icon={RotateCcw}
            label="Reset preview"
            onClick={() => reset(key + 1)}
          />
          <Btn
            icon={wide ? Minimize : Maximize}
            label="Toggle focus mode"
            onClick={() => expand(!wide)}
          />
        </header>
        <section>
          <div className="devices">
            <Btn
              icon={Monitor}
              label="Desktop"
              active={!mobile}
              onClick={() => size(false)}
            />
            <Btn
              icon={Smartphone}
              label="Narrow preview"
              active={mobile}
              onClick={() => size(true)}
            />
          </div>
          <div className={"frame " + (mobile ? "narrow" : "")}>
            <Preview key={key} page={page} go={go} light={dark} />
          </div>
          <small className="caption">
            Interactive prototype　·　Sample media only
          </small>
        </section>
      </main>
    </div>
  );
}
export function Preview({
  page,
  go,
  light,
}: {
  page: number;
  go: (i: number) => void;
  light: boolean;
}) {
  const [record, mode] = useState(false),
    [choice, select] = useState(0),
    [prefs, update] = useState([true, false, true, false]),
    [paused, pause] = useState(false),
    [time, tick] = useState(0),
    [marks, mark] = useState<number[]>([]),
    [notice, say] = useState(""),
    [filter, search] = useState(""),
    [source, setSource] = useState(0);
  useEffect(() => {
    if (page !== 1 || paused) return;
    const id = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [page, paused]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => say(""), 2200);
    return () => clearTimeout(id);
  }, [notice]);
  const toggle = (i: number) => update(prefs.map((p, j) => (j === i ? !p : p)));
  const setting = (i: number) => (
    <Toggle
      key={i}
      label={["Microphone", "Camera", "Highlight clicks", "Tab audio"][i]}
      value={prefs[i]}
      change={() => toggle(i)}
    />
  );
  const start = () => {
    tick(0);
    mark([]);
    pause(false);
    go(1);
  };
  const choices = record
    ? ["Browser tab", "Window", "Entire screen"]
    : ["Visible area", "Full page", "Select region"];
  const content =
    page === 0 ? (
      <>
        <div className="row justify-between">
          <Brand />
          <div className="row">
            <Btn icon={History} label="Library" onClick={() => go(4)} />
            <Btn icon={Settings} label="Settings" onClick={() => go(5)} />
          </div>
        </div>
        <div className="tabs">
          {["Screenshot", "Record"].map((t, i) => (
            <button
              key={t}
              aria-pressed={record === !!i}
              onClick={() => {
                mode(!!i);
                select(0);
              }}
            >
              {i ? <Video /> : <Camera />}
              {t}
            </button>
          ))}
        </div>
        <h5>{record ? "Recording source" : "Capture mode"}</h5>
        {choices.map((t, i) => {
          const Icon = (
            record
              ? [PanelTop, AppWindow, Monitor]
              : [Scan, ScanLine, BoxSelect]
          )[i];
          return (
            <button
              className="choice"
              key={t}
              aria-pressed={choice === i}
              onClick={() => select(i)}
            >
              <Icon />
              <span>
                {t}
                <small>
                  {
                    (record
                      ? [
                          "This browser tab only",
                          "Choose an application",
                          "Everything on your display",
                        ]
                      : [
                          "What you see on screen",
                          "The entire scrollable page",
                          "Draw a custom area",
                        ])[i]
                  }
                </small>
              </span>
              <i>{choice === i && <Check />}</i>
            </button>
          );
        })}
        {record && [0, 1, 2, 3].map(setting)}
        <button
          className="primary"
          onClick={() => {
            setSource(choice);
            record ? start() : go(2);
          }}
        >
          {record ? <Video /> : <Camera />}
          {record ? "Start recording" : "Capture screenshot"}
          <ArrowRight />
        </button>
      </>
    ) : page === 1 ? (
      <>
        <div className="row wrap">
          <span className={paused ? "" : "live"}>● {clock(time)}</span>
          <Btn
            icon={paused ? Play : Pause}
            label={paused ? "Resume" : "Pause"}
            onClick={() => pause(!paused)}
          />
          <Btn
            icon={Flag}
            label="Add marker"
            onClick={() => {
              mark([...marks, time]);
              say("Marked " + clock(time));
            }}
          />
          <Btn
            icon={prefs[0] ? Mic : MicOff}
            label="Microphone"
            active={prefs[0]}
            onClick={() => toggle(0)}
          />
          <Btn
            icon={Camera}
            label="Snapshot"
            onClick={() => say("Simulated snapshot at " + clock(time))}
          />
          <button className="stop" onClick={() => go(3)}>
            <Square />
            Stop
          </button>
        </div>
        <small>
          {["Browser tab", "Window", "Entire screen"][source]} ·{" "}
          {paused ? "Paused" : "Recording simulation"} · {marks.length} markers
        </small>
      </>
    ) : page === 2 || page === 3 ? (
      <Editor
        key={page}
        video={page === 3}
        title={
          page === 2
            ? ["Visible area", "Full page", "Selected region"][source]
            : "Recording"
        }
        markers={marks}
        notify={say}
      />
    ) : page === 4 ? (
      <>
        <h2>Library</h2>
        <input
          type="search"
          placeholder="Search sample captures"
          aria-label="Search captures"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        {["Mountain lake.png", "Product tour.webm", "Landscape.png"]
          .filter((n) => n.toLowerCase().includes(filter.toLowerCase()))
          .map((n) => (
            <button
              className="item"
              key={n}
              onClick={() => go(n.endsWith("png") ? 2 : 3)}
            >
              <Scene />
              {n}
              <ArrowRight />
            </button>
          ))}
        {!["mountain lake.png", "product tour.webm", "landscape.png"].some(
          (n) => n.includes(filter.toLowerCase()),
        ) && <p>No matches</p>}
      </>
    ) : page === 5 ? (
      <>
        <h2>Recording settings</h2>
        {prefs.map((_, i) => setting(i))}
        <button className="primary" onClick={() => go(0)}>
          Back to popup
        </button>
      </>
    ) : page === 6 ? (
      <>
        <Brand />
        <h2>Design tokens</h2>
        {[
          "accent",
          "green",
          "selected",
          "ink",
          "muted",
          "line",
          "soft",
          "bg",
        ].map((n) => (
          <div className="token" key={n}>
            <i style={{ background: "var(--" + n + ")" }} />
            --{n}
          </div>
        ))}
        <h2>Heading · 22px</h2>Body · 14px<small>Caption · 12px</small>
      </>
    ) : (
      <>
        <Brand />
        <h2>Components</h2>
        {setting(0)}
        <div className="row">
          <Btn icon={Camera} label="Capture" onClick={() => go(0)} />
          <Btn icon={Film} label="Video" onClick={() => go(3)} />
          <button className="stop" onClick={() => go(3)}>
            <Square />
            Stop
          </button>
        </div>
        <button className="primary" onClick={start}>
          Start recording
        </button>
      </>
    );
  return (
    <article className={(light ? "light" : "dark") + " p" + page}>
      {content}
      {notice && <output>{notice}</output>}
    </article>
  );
}
type Clip = { a: number; b: number };
function Editor({
  video,
  title,
  markers,
  notify,
}: {
  video: boolean;
  title: string;
  markers: number[];
  notify: (s: string) => void;
}) {
  const [history, save] = useState<Clip[][]>([[{ a: 0, b: 60 }]]),
    [index, move] = useState(0),
    [pos, seek] = useState(20),
    [playing, play] = useState(false),
    [tool, pick] = useState(0),
    [items, draw] = useState<{ x: number; y: number; type: number }[]>([]);
  const clips = history[index],
    duration = clips.reduce((s, c) => s + c.b - c.a, 0);
  let offset = 0;
  const segments = clips.map((c) => {
    const start = offset;
    offset += c.b - c.a;
    return { ...c, start, end: offset };
  });
  const current = segments.find((c) => pos < c.end) ?? segments.at(-1)!;
  const sourceTime = current.a + pos - current.start;
  function edit(next: Clip[]) {
    save([...history.slice(0, index + 1), next]);
    move(index + 1);
    play(false);
  }
  useEffect(() => {
    if (!playing) return;
    if (pos >= duration) {
      play(false);
      return;
    }
    const id = setTimeout(() => seek(pos + 1), 1000);
    return () => clearTimeout(id);
  }, [playing, pos, duration]);
  return (
    <>
      <div className="row wrap">
        <b>{title}</b>
        <div className="spacer" />
        <button
          className="export"
          onClick={() =>
            notify(
              "Preview only · " +
                (video ? clock(duration) + " WebM" : "PNG image"),
            )
          }
        >
          <Download />
          Export preview
        </button>
      </div>
      <div
        className="media"
        style={{ cursor: video ? "default" : "crosshair" }}
        onClick={(e) => {
          if (video) return;
          const r = e.currentTarget.getBoundingClientRect();
          draw([
            ...items,
            {
              x: ((e.clientX - r.left) * 100) / r.width,
              y: ((e.clientY - r.top) * 100) / r.height,
              type: tool,
            },
          ]);
        }}
      >
        <div
          style={{
            transform: video ? "scale(" + (1 + sourceTime / 250) + ")" : "",
          }}
        >
          <Scene />
        </div>
        {items.map((v, i) => (
          <span key={i} style={{ left: v.x + "%", top: v.y + "%" }}>
            {v.type ? <ArrowUpRight /> : i + 1}
          </span>
        ))}
      </div>
      {video ? (
        <>
          <div className="row wrap">
            <Btn
              icon={playing ? Pause : Play}
              label={playing ? "Pause" : "Play"}
              onClick={() => {
                if (pos === duration) seek(0);
                play(!playing);
              }}
            />
            {clock(pos)} / {clock(duration)}
            <div className="spacer" />
            <Btn
              icon={Scissors}
              label="Split"
              disabled={pos === current.start || pos === current.end}
              onClick={() =>
                edit(
                  segments.flatMap((c) =>
                    c === current
                      ? [
                          { a: c.a, b: sourceTime },
                          { a: sourceTime, b: c.b },
                        ]
                      : [c],
                  ),
                )
              }
            />
            <Btn
              icon={Trash2}
              label="Delete segment"
              disabled={clips.length === 1}
              onClick={() => {
                edit(segments.filter((c) => c !== current));
                seek(current.start);
              }}
            />
            <Btn
              icon={Undo2}
              label="Undo"
              disabled={!index}
              onClick={() => {
                move(index - 1);
                seek(0);
              }}
            />
            <Btn
              icon={Redo2}
              label="Redo"
              disabled={index === history.length - 1}
              onClick={() => {
                move(index + 1);
                seek(0);
              }}
            />
          </div>
          <div className="row wrap">
            <button
              disabled={pos === 0 || pos === duration}
              onClick={() => {
                edit(
                  segments
                    .filter((c) => c.end > pos)
                    .map((c) =>
                      c === current ? { a: sourceTime, b: c.b } : c,
                    ),
                );
                seek(0);
              }}
            >
              Trim start
            </button>
            <button
              disabled={pos === 0 || pos === duration}
              onClick={() =>
                edit(
                  segments
                    .filter((c) => c.start < pos)
                    .map((c) =>
                      c === current ? { a: c.a, b: sourceTime } : c,
                    ),
                )
              }
            >
              Trim end
            </button>
          </div>
          <input
            type="range"
            aria-label="Playhead"
            min={0}
            max={duration}
            value={pos}
            onChange={(e) => seek(+e.target.value)}
          />
          <div className="track">
            {segments.map((c) => (
              <button
                key={c.a}
                aria-label={"Segment starting at " + clock(c.start)}
                aria-pressed={current === c}
                style={{ flex: c.end - c.start }}
                onClick={() => seek(c.start)}
              >
                {clock(c.end - c.start)}
              </button>
            ))}
          </div>
          <small>
            Sample timeline · Split at the playhead, then select a segment to
            delete it.
          </small>
          {markers.length > 0 && (
            <small>Session markers · {markers.map(clock).join(", ")}</small>
          )}
        </>
      ) : (
        <>
          <div className="row wrap">
            <button aria-pressed={!tool} onClick={() => pick(0)}>
              Number
            </button>
            <button aria-pressed={!!tool} onClick={() => pick(1)}>
              <ArrowUpRight />
              Arrow
            </button>
            <Btn
              icon={Undo2}
              label="Undo"
              disabled={!items.length}
              onClick={() => draw(items.slice(0, -1))}
            />
          </div>
          <small>Click the image to place an annotation.</small>
        </>
      )}
    </>
  );
}
if (typeof document !== "undefined")
  createRoot(document.getElementById("root")!).render(<Studio />);
