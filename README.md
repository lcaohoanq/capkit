<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.webp">
    <img src="assets/banner.webp" width="100%" alt="CapKit — Capture. Record. Edit.">
  </picture>
</h1>

**CapKit is a local-first screenshot tool, screen recorder, and video editor for Chromium.** Capture a full page, annotate a screenshot, or cut a long walkthrough down to the steps worth sharing. Your files stay on your device.

[Demo](#demo) · [Install](#install-the-extension) · [Screenshots](#take-a-screenshot) · [Recording](#record-a-walkthrough) · [Video editor](#edit-a-local-video) · [CLI](#automate-with-the-cli) · [Development](#development)

## Demo

<!-- editor-demo -->

**Watch a 12-second clip become 8 seconds.** CapKit’s CLI removed the orange section. At four seconds, the source clock jumps straight to eight. Click the image to open the MP4.

[![A source clock above a timeline with the middle four seconds marked for removal](assets/cut.png)](assets/cut.mp4)

[Original clip (12s)](assets/source-clip.webm) · [Edited clip (8s)](assets/cut.mp4)

## Install the extension

Use Chrome 116 or newer. From the repository root, run the following with [pnpm](https://pnpm.io/).

```sh
pnpm install
pnpm extension
```

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `apps/extension/.output/chrome-mv3`. If you have a packaged ZIP, extract it first and select the folder containing `manifest.json`.
3. Open a regular web page and click **CapKit** in the extensions menu.

## Take a screenshot

Open CapKit and click **Capture & copy** to copy the visible area as a PNG. The popup closes automatically when the image is ready to paste. For a scrolling screenshot, choose **Full page** first and keep the popup open until copying finishes.

Choose **Capture & edit** to open the screenshot editor. **Select region** always opens the editor for cropping. Draw freehand with **Pen**, drag a **Rectangle**, or add arrows and numbered steps, pick a frame and wallpaper, then copy or save the PNG. Press **Ctrl+Z** (**⌘Z** on Mac) to undo the last annotation or crop. Save before closing the editor.

<details>
<summary>Keyboard shortcuts and full-page capture limits</summary>

Check assigned keys at `chrome://extensions/shortcuts` if another app uses a shortcut.

| Shortcut | Capture |
| --- | --- |
| Alt+Shift+V | Visible area |
| Alt+Shift+S | Region on a frozen screenshot. In an open editor it activates Crop. Escape cancels the selection |
| Alt+Shift+F | Vertical page capture. Stay on the tab until the editor opens |

The editor consumes the temporary local copy on open. Unclaimed captures older than an hour are cleaned up on the next capture. The capkit.invalid URL is a local cache key only.

Full page uses the initial document height and visible width. Nested scroll regions stay at their current position. Dynamic content, sticky elements and scrollbars can affect the result. Limits are 60 screens, 32,767 output rows and 64 megapixels. Browser-internal pages and protected sites may reject capture.

</details>

## Record a walkthrough

Open **Record → Open recorder**. Keep the recorder tab open until saving finishes. If you stumble during a demo, mark the last ten seconds for exclusion and keep talking. The editor applies the cut when you open the recording.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/workflow-dark.webp">
  <img src="assets/workflow.webp" width="100%" alt="In a 40-second recording, exclude 0:20 through 0:30 to export a 30-second video.">
</picture>

1. Choose **Screen** for a tab, window or display, or **Camera** for camera-only capture. Microphone and source audio start off. To include shared audio, enable it in CapKit and the browser picker where available.
2. Choose a source and grant permissions. The preview counts down for three seconds before recording starts. Press Escape in the recorder tab or click Cancel to release the source without saving a file. Chrome controls which sources are available. Use **Float controls** on supported browsers. When recording the whole display, the controls may appear in the result.
3. Pause and resume, download a PNG frame, or mark a timestamp, split point or ten-second exclusion. Undo removes the last note. Time spent paused does not count toward the timeline.
4. Stop from CapKit or the browser sharing indicator. Choose **Edit video** to review the cuts and export. You can also download the original WebM and use **Save notes** for a JSON sidecar.

**Before sharing**, check the rendered export. The original WebM and portable `.capkit` project both include footage you marked for exclusion.

<details>
<summary>Recording storage, recovery, and cleanup</summary>

CapKit requests WebM chunks every two seconds. A dedicated worker writes them to extension-local OPFS and saves a metadata checkpoint. The recorder lists partial files after interruptions. Recent chunks may be lost and partial playback is not guaranteed. Download important recordings before clearing browser data or uninstalling. Delete a saved recording with the trash button.

Both deletion options default to off. **Find duplicates** compares file contents and labels matches for manual review. Storage figures are browser quota estimates, separate from total disk space.

- Enabling retention permanently removes completed recordings and notes older than the chosen age on future recorder launches, including unexported footage. Partial recordings and separate editor drafts are excluded.
- On browsers with a save picker, opening a completed recording directly from the recorder offers a one-project option to remove the original after **Export all**. It checks the saved bytes, duration and source identity. Removed footage is lost. Selection exports, ordinary browser downloads and CLI commands never trigger this option.

</details>

## Edit a local video

Open **Record → Edit a local video**, or select **Edit video** beside a recording. For the standalone app run `pnpm editor`, or run `pnpm standalone` and open `CapKit-Editor.html` in Chromium. The extension and standalone app have separate local libraries.

- Drag the playhead, choose **Split**, then select a clip and use the trash button to remove it. Set in and out points to keep, delete or export a range. The step controls move 1/30 second.
- Recorder splits and exclusions are applied on open. If every frame was excluded the editor shows a warning and restores the source. **Restore original** reverses all cuts.
- **Save draft** stores the timeline and a source copy in this browser. Save before switching projects. Delete a draft to remove its local copy. The recorder original is managed separately.
- **Portable project** downloads a .capkit file containing the complete source, including excluded footage. Use this to move between apps. Share the rendered export instead when footage needs to be omitted.
- Export uses browser playback and MediaRecorder at up to 30 fps. Keep the editor visible until the download starts. **WebM** is the default. Choose **MP4** or **MOV** in the format menu when supported by your browser. MOV uses H.264 with AAC or, when AAC recording is unavailable, uncompressed stereo PCM. PCM adds about 11.5 MB per minute. Output is buffered until completion, so long exports can consume substantial memory. Cuts and audio boundaries are approximate. Check the rendered file before sharing, especially near sensitive material.

<details>
<summary>Quality presets and file size limits</summary>

Recorder and editor settings are saved separately in each app. Start with Balanced for general screen recording. For text-heavy demos try 1080p at 24 fps. Check a short sample at the intended viewing size. Select Original to remove the resolution cap. Custom resolution sets the shorter edge in pixels and keeps aspect ratio within even-pixel rounding.

| Preset | Short edge | FPS cap | Video kbps | Audio kbps |
| --- | ---: | ---: | ---: | ---: |
| Tiny | 480 | 15 | 500 | 64 |
| Small | 720 | 24 | 1000 | 80 |
| Balanced | 1080 | 30 | 2500 | 96 |
| High | 1080 | 60 | 5000 | 128 |
| Ultra | 1440 | 60 | 10000 | 160 |

Browser bitrate and size figures are estimates. The editor checks the actual byte count when a maximum MB value is set and can retry once at a lower bitrate. A failed limit check keeps the source and skips the download. Video exports still run at playback speed and can use significant memory.

</details>

## Automate with the CLI

Use Node 22.18+ with FFmpeg and ffprobe on PATH. Run `pnpm install` and `pnpm --dir apps/cli exec playwright install chromium`. See `node apps/cli/capkit.mjs --help` for options. The examples use a local site you control. Start it with `python3 -m http.server 8123 --bind 127.0.0.1 --directory apps/extension` in a separate terminal.

```sh
pnpm capkit capture http://127.0.0.1:8123/fixture.html --full-page --output page.png
pnpm capkit capture http://127.0.0.1:8123/fixture.html --mobile --viewport 390x844 --element header --output header.png
pnpm capkit capture http://127.0.0.1:8123/fixture.html --region 0,0,300,160 --output area.png
```

The recorder starts an isolated browser. Use `--headed` to interact manually. Use the same session name on each call. Browser recordings are silent. The session keeps its own page and cookies separate from your regular browser. Use test data and avoid putting secrets in commands.

```sh
pnpm capkit record start http://127.0.0.1:8123/fixture.html --session demo
pnpm capkit record click header --session demo
pnpm capkit record pause --session demo
pnpm capkit record resume --session demo
pnpm capkit record marker "Header visible" --session demo
pnpm capkit record capture --session demo --output step.png
pnpm capkit record stop --session demo --output demo.webm
```

Use `record status` to see elapsed time and markers. Pause ends a segment and resume starts another. Stop joins the segments and returns markers in JSON. Use `record discard` to close without saving. The worker discards temporary footage after 30 minutes without commands, including during an unattended recording. A hard process kill may leave temporary files.

### Offline cuts and export

Recreate the [demo](#demo) with the included source clip.

```sh
pnpm capkit edit cut assets/source-clip.webm --remove 4-8 --output demo-cut.mp4
```

```sh
pnpm capkit edit trim input.webm --from 00:05 --to 01:30 --output trimmed.mp4
pnpm capkit edit cut input.mp4 --remove 3-8,12-15 --output cut.webm
pnpm capkit export demo.capkit --output final.mp4
pnpm capkit export demo.capkit --output final.mov
```

Times refer to the input timeline, including edits already stored in portable projects. Outputs use new paths and keep the original. FFmpeg re-encodes video and the first audio track if present. Boundaries are subject to source frame and sample timing.

### Agent integration

For agents, invoke `node apps/cli/capkit.mjs` directly to avoid package-manager output. Commands produce one JSON result on stdout or an error on stderr. Use `--json` for structured help. Exit codes are 0 for success, 1 for runtime failure and 2 for usage errors. Run `npm test` for unit and local media tests and `npm run test:browser` for an isolated Chromium smoke test.

### CLI compression

```sh
pnpm capkit compress input.webm --target-size 25MB --resolution 720p --fps 24 --output share.mp4
pnpm capkit compress input.mp4 --preset balanced --output demo.webm
pnpm capkit compress input.mp4 --resolution original --crf 21 --audio-kbps 96 --output sharp.mp4
```

The CLI uses decimal KB, MB and GB. Choose one of `--crf`, `--video-kbps` or `--target-size`. A target size overrides the preset video bitrate. Two-pass software encoding reserves space for audio and container data, retries oversized results and publishes only files within the cap. For optional NVIDIA encoding use `--encoder nvenc` with MP4 or MOV and no size target. It requires a compatible FFmpeg build, device and driver.

## Development

Run `pnpm extension:dev` for extension development or `pnpm extension:zip` to package the build. Reload the extension after rebuilding. Run `npm test` and `npm run build` from the root.

### Record the editor demo

With the CLI prerequisites and Playwright Chromium installed, run `npm run demo:readme`. The command builds the standalone editor, loads the sample clip in an isolated browser, splits at 4s and 8s, deletes the middle clip and plays across the cut. It saves a screenshot and an MP4 in `assets/` and adds the editor preview to this README. No camera or desktop access is needed.

### Design Studio

Explore CapKit before connecting browser capture APIs. The studio uses sample media and in-memory state. It never requests access to your screen, camera or microphone.

Run `pnpm install` and `pnpm dev` from the workspace root. Run `pnpm standalone` to build a self-contained `CapKit.html` that opens directly in a browser.

Try **Record → Start recording → Add marker → Stop**. The editor uses a 60-second animated sample regardless of session length. Move the playhead, split, delete a segment, then undo. Export preview reports the proposed output without writing media. Switch to Image editor to place numbered notes or arrows.

The theme button swaps the light and dark treatments of the studio and preview. The phone button limits the preview width. Reset clears the preview state.

### Shared wallpapers

Add JPG, JPEG, PNG, WebP or SVG originals to `packages/assets/wallpapers/` with lowercase extensions and unique filenames before the extension. Run `pnpm assets:generate` with ImageMagick 7 installed to create missing 96 × 72 WebP previews in `packages/assets/wallpaper-thumbnails/`. Existing previews are preserved. To refresh one, remove its preview and run the command again. Rebuild the extension to update the gallery.

### Browser checks

Serve the fixture with `python3 -m http.server 8123 --bind 127.0.0.1 --directory apps/extension` and open http://127.0.0.1:8123/fixture.html.

<details>
<summary>Screenshot checklist</summary>

After building, run `node --test apps/cli/instant.test.mjs` to verify one-click capture and paste from the Chromium toolbar popup. This replaces the clipboard contents.

After `npm run standalone`, run `node --test apps/cli/drawing.test.mjs` with Playwright Chromium installed to check pen and rectangle annotations, cropping, framing, undo, clipboard paste and PNG output in the unpacked editor. The test uses a local fixture and replaces the clipboard contents.

- Start midway down the page. Verify the saved full image has a single header, rows 0 through 44 in order and the footer. Check the original scroll position.
- Repeat at 1× and 2× display scale. Crop in both drag directions and test Escape.
- Try each shortcut, toggle themes, annotate, undo, paste a copied image and open a saved PNG.
- Change tabs during stitching and verify the capture stops and restores the page.

</details>

<details>
<summary>Live recording checklist</summary>

- Close the popup, switch tabs, reopen the recorder and verify the running timer. Test browser stop, pause, resume, PNG capture and floating controls.
- Record each available source, including a camera. Verify microphone-only, source-only and mixed audio. Cancel a picker and deny microphone access, then confirm sharing ends.
- Check a 30-minute recording under Linux Wayland for memory growth, disk usage, audio sync and playback after download.
- Interrupt a disposable session and reopen the recorder to inspect saved chunks. Test short writes with the simulated storage tests in `npm test`.

</details>

See the [product plan](plan.md) and [implementation checklist](task.md).

## Automated GitHub releases

Pull requests targeting `main` run the build, unit tests, and Chromium checks. Download the **capkit-release** artifact from the workflow run to inspect the proposed build.

Each successful push to `main` publishes a [GitHub release](https://github.com/lcaohoanq/capkit/releases) with generated notes, a Chromium extension ZIP, the standalone `CapKit-Editor.html`, and `SHA256SUMS.txt`. Run `sha256sum -c SHA256SUMS.txt` in the download directory to verify both files.

The workflow queues pushes and increments the patch number from the highest stable `vX.Y.Z` tag or the extension package version, whichever is higher. It ignores variant tags such as `v0.4.4-lite`. The build uses the new version in its manifest and tags the tested commit without committing a version change back to `main`. Rerunning a published commit keeps its existing release.

Only the publish job receives write access via GitHub's built-in token. If publication fails, inspect the run and any draft release before retrying. The workflow leaves existing drafts and published releases untouched.
