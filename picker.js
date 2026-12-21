import { profiles, estimate } from "./quality.js";
import { $ } from "./ui.js";
export function picker(key, changed = () => {}) {
  const host = $("quality");
  const record = key === "recordQuality";
  host.innerHTML = `<label>${record ? "Recording" : "Export"} quality <select id="preset"></select></label>
 <small id="estimate"></small>
 <details><summary>Resolution and bitrate</summary>
 <div class="row">
 <label>Resolution <select id="size"></select></label>
 <label id="custom">Short edge (px) <input type="number" min="144" max="4320" id="height"></label>
 <label>FPS cap <select id="fps"></select></label>
 <label>Video (kbps) <input type="number" min="100" max="100000" id="bitrate"></label>
 <label id="audioLabel">Audio (kbps) <select id="audioRate"></select></label>
 <small id="pcm" hidden>PCM stereo · 1536 kbps</small></div></details>`;
  const fields = {
    fps: $("fps"),
    height: $("height"),
    video: $("bitrate"),
    audio: $("audioRate"),
  };
  const sizes = [0, 480, 720, 1080, 1440, 2160];
  for (const name of [...Object.keys(profiles), "Custom"])
    $("preset").add(new Option(name));
  for (const n of [...sizes, -1])
    $("size").add(
      new Option(n === -1 ? "Custom" : n ? n + "p" : "Original", n),
    );
  for (const n of [15, 20, 24, 30, 60]) fields.fps.add(new Option(n));
  for (const n of [64, 80, 96, 128, 160, 192]) fields.audio.add(new Option(n));
  let q = { ...profiles.Balanced };
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (
      saved &&
      Object.entries(fields).every(([k, input]) => {
        const n = saved[k];
        return (
          Number.isInteger(n) &&
          (input.options
            ? [...input.options].some((o) => +o.value === n)
            : (k === "height" && n === 0) ||
              (n >= +input.min && n <= +input.max))
        );
      })
    )
      q = saved;
  } catch {}
  function sync() {
    $("preset").value =
      Object.keys(profiles).find((name) =>
        Object.keys(fields).every((k) => q[k] === profiles[name][k]),
      ) ?? "Custom";
    $("size").value = sizes.includes(q.height) ? q.height : -1;
    $("custom").hidden = $("size").value !== "-1";
    for (const [key, input] of Object.entries(fields)) input.value = q[key];
  }
  function update(value) {
    q = value;
    sync();
    localStorage.setItem(key, JSON.stringify(q));
    changed();
  }
  $("preset").onchange = (e) => {
    if (profiles[e.target.value]) update({ ...profiles[e.target.value] });
    else host.querySelector("details").open = true;
  };
  $("size").onchange = (e) =>
    update({ ...q, height: +e.target.value === -1 ? 900 : +e.target.value });
  for (const [key, input] of Object.entries(fields))
    input.onchange = () =>
      update({
        ...q,
        [key]: input.options
          ? +input.value
          : Math.max(
              +input.min,
              Math.min(+input.max, Math.round(+input.value)),
            ),
      });
  sync();
  return {
    get value() {
      return { ...q };
    },
    show(seconds = 60, audio = q.audio, pcm = false) {
      $("pcm").hidden = !pcm;
      $("audioLabel").hidden = pcm || !audio;
      $("estimate").textContent =
        (q.height ? q.height + "p max" : "Original size") +
        " · " +
        q.fps +
        " fps · ≈ " +
        estimate({ ...q, audio }, seconds).toFixed(1) +
        " MB" +
        (record ? " / min" : " total");
    },
  };
}
