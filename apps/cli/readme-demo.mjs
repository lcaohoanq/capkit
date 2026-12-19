// Run from the workspace root via npm run demo:readme.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const dir = await mkdtemp(join(tmpdir(), "capkit-demo-"));
const sample = resolve("assets/source-clip.webm");
const viewport = { width: 1200, height: 900 };
function ffmpeg(...args) {
  execFileSync("ffmpeg", ["-v", "error", ...args], { stdio: "inherit" });
}

async function record(browser) {
  const context = await browser.newContext({
    viewport,
    recordVideo: { dir, size: viewport },
    reducedMotion: "reduce",
    colorScheme: "dark",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const hold = (ms) => page.waitForTimeout(ms); // Pause for viewers between actions.
  async function click(name) {
    await button(name).hover();
    await hold(400);
    await button(name).click();
    await hold(800);
  }
  await page.goto(pathToFileURL(resolve("CapKit-Editor.html")).href);
  await page.locator('input[type="file"]').setInputFiles(sample);
  await page.waitForFunction(() => document.querySelector("video")?.readyState >= 2);
  const playhead = page.getByRole("slider", { name: "Playhead" });
  async function seek(seconds) {
    // Set the native range value at microsecond precision, then notify React.
    await playhead.evaluate((slider, time) => {
      const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      set.call(slider, String(time));
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    }, seconds * 1000000);
    await page.waitForFunction((time) => {
      const video = document.querySelector("video");
      return !video.seeking && Math.abs(video.currentTime - time) < 0.1;
    }, seconds);
  }
  const duration = Number(await playhead.getAttribute("max"));
  assert.ok(Math.abs(duration - 12000000) < 100000);
  await hold(1000);
  for (const seconds of [4, 8]) {
    await seek(seconds);
    await click("Split");
  }
  await click("Clip 2");
  await page.waitForFunction(() => {
    const video = document.querySelector("video");
    return !video.seeking && video.readyState >= 2;
  });
  await page.screenshot({ path: join(dir, "editor.png") });
  await click("Delete current clip");
  assert.equal(await page.locator(".strip button").count(), 2);
  assert.equal(Number(await playhead.getAttribute("max")), duration - 4000000);
  await seek(2.5);
  await click("Play");
  await page.waitForFunction(() => document.querySelector("video").currentTime >= 8);
  await hold(1200);
  await click("Pause");
  await context.close();
  return page.video().path();
}

try {
  const browser = await chromium.launch();
  let video;
  try {
    video = await record(browser);
  } finally {
    await browser.close();
  }
  ffmpeg("-i", video, "-an", "-c:v", "libx264", "-crf", "20",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", join(dir, "editor.mp4"));
  for (const file of ["editor.png", "editor.mp4"]) {
    await copyFile(join(dir, file), join("assets", file));
  }
  const readme = await readFile("README.md", "utf8");
  const marker = "<!-- editor-demo -->";
  if (readme.includes(marker)) {
    const demo = [
      "**Watch the standalone editor in action.** Playwright splits the sample clip twice, removes the middle section and previews the cut.",
      "",
      "[![CapKit editor with the middle clip selected. Open the video walkthrough.](assets/editor.png)](assets/editor.mp4)",
      "",
      "[Watch the editor walkthrough (MP4)](assets/editor.mp4)",
    ].join("\n");
    await writeFile("README.md", readme.replace(marker, demo));
  }
} finally {
  await rm(dir, { recursive: true, force: true });
}
