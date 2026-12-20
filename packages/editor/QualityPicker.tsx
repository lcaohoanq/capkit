import React, { useState } from "react";
import { estimate, profiles, type Quality } from "./quality";
import "./quality.css";
export function useQuality(key: string) {
  const [q, set] = useState<Quality>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? "null");
      if (
        v &&
        Number.isInteger(v.height) &&
        v.height >= 0 &&
        v.height <= 4320 &&
        [15, 20, 24, 30, 60].includes(v.fps) &&
        Number.isInteger(v.video) &&
        v.video >= 100 &&
        v.video <= 100000 &&
        [64, 80, 96, 128, 160, 192].includes(v.audio)
      )
        return v;
    } catch {}
    return profiles.Balanced;
  });
  return [
    q,
    (value: Quality) => {
      set(value);
      localStorage.setItem(key, JSON.stringify(value));
    },
  ] as const;
}
export function QualityPicker({
  q,
  change,
  seconds = 60,
  record = false,
  pcm = false,
  hasAudio = true,
}: {
  q: Quality;
  change: (q: Quality) => void;
  seconds?: number;
  record?: boolean;
  pcm?: boolean;
  hasAudio?: boolean;
}) {
  const name =
    Object.keys(profiles).find((k) =>
      Object.keys(profiles[k]).every(
        (k2) => profiles[k][k2 as keyof Quality] === q[k2 as keyof Quality],
      ),
    ) ?? "Custom";
  const sizes = [0, 480, 720, 1080, 1440, 2160];
  const [custom, setCustom] = useState(!sizes.includes(q.height));
  const rate = { ...q, audio: pcm ? 1536 : hasAudio ? q.audio : 0 };
  return (
    <div className="quality">
      <label>
        {record ? "Recording" : "Export"} quality
        <select
          value={name}
          onChange={(e) => {
            const next = profiles[e.target.value];
            if (next) {
              change(next);
              setCustom(false);
            }
          }}
        >
          {Object.keys(profiles).map((n) => (
            <option key={n}>{n}</option>
          ))}
          {name === "Custom" && <option>Custom</option>}
        </select>
      </label>
      <small>
        {q.height ? q.height + "p max" : "Original size"} · {q.fps} fps · ≈{" "}
        {estimate(rate, seconds).toFixed(1)} MB{record ? " / min" : " total"}
      </small>
      <details>
        <summary>Resolution and bitrate</summary>
        <label>
          Resolution
          <select
            value={custom ? -1 : q.height}
            onChange={(e) => {
              const n = Number(e.target.value);
              setCustom(n === -1);
              change({ ...q, height: n === -1 ? 900 : n });
            }}
          >
            {sizes.map((n) => (
              <option key={n} value={n}>
                {n ? n + "p" : "Original"}
              </option>
            ))}
            <option value={-1}>Custom</option>
          </select>
        </label>
        {custom && (
          <label>
            Short edge (px)
            <input
              type="number"
              min={144}
              max={4320}
              defaultValue={q.height}
              onBlur={(e) => {
                const height = Math.max(
                  144,
                  Math.min(4320, Math.round(+e.target.value)),
                );
                e.target.value = String(height);
                change({ ...q, height });
              }}
            />
          </label>
        )}
        <label>
          FPS cap
          <select
            value={q.fps}
            onChange={(e) => change({ ...q, fps: +e.target.value })}
          >
            {[15, 20, 24, 30, 60].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label>
          Video (kbps)
          <input
            type="number"
            min={100}
            max={100000}
            key={q.video}
            defaultValue={q.video}
            onBlur={(e) => {
              const video = Math.min(
                100000,
                Math.max(100, Math.round(+e.target.value)),
              );
              e.target.value = String(video);
              change({ ...q, video });
            }}
          />
        </label>
        {pcm && <small>PCM stereo · 1536 kbps</small>}
        {hasAudio && !pcm && (
          <label>
            Audio (kbps)
            <select
              value={q.audio}
              onChange={(e) => change({ ...q, audio: +e.target.value })}
            >
              {[64, 80, 96, 128, 160, 192].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
      </details>
    </div>
  );
}
