# CapKit Design Studio

Explore CapKit before connecting browser capture APIs. The studio uses sample media and in-memory state. It never requests access to your screen, camera or microphone.

Run `pnpm install` and `pnpm dev` from the workspace root. Run `pnpm standalone` to build a self-contained `CapKit.html` that opens directly in a browser. Run `pnpm test` for the server rendering smoke check.

Try **Record → Start recording → Add marker → Stop**. The editor uses a 60-second animated sample regardless of session length. Move the playhead, split, delete a segment, then undo. Export preview reports the proposed output without writing media. Switch to Image editor to place numbered notes or arrows.

The theme button swaps the light and dark treatments of the studio and preview. The phone button limits the preview width. Reset clears the preview state.

See the [plan](plan.md) and [checklist](task.md).

## Screenshot extension · Chromium MV3

Run `pnpm install`, then `pnpm extension` for a WXT production build. Use `pnpm extension:dev` for development or `pnpm extension:zip` to package the build. Open `chrome://extensions`, enable Developer mode, click **Load unpacked** and select `apps/extension/.output/chrome-mv3`. For the ZIP distribution, extract it first and select the folder containing manifest.json. Reload the extension after rebuilding.

Use the toolbar popup on an HTTP or HTTPS page. Check assigned keys at `chrome://extensions/shortcuts` if another app uses a shortcut.

| Shortcut | Capture |
| --- | --- |
| Alt+Shift+V | Visible area |
| Alt+Shift+S | Region on a frozen screenshot. In an open editor it activates Crop. Escape cancels the selection |
| Alt+Shift+F | Vertical page capture. Stay on the tab until the editor opens |

Choose Number or Arrow, click to annotate, then copy or save the PNG. Save before reloading or closing the editor. The editor consumes the temporary local copy on open. Unclaimed captures older than an hour are cleaned up on the next capture. The capkit.invalid URL is a local cache key only.

Full page uses the initial document height and visible width. Nested scroll regions stay at their current position. Dynamic content, sticky elements and scrollbars can affect the result. Limits are 60 screens, 32,767 output rows and 64 megapixels. Browser-internal pages and protected sites may reject capture.

### Browser checks

Serve the fixture with `python3 -m http.server 8123 --bind 127.0.0.1 --directory apps/extension` and open http://127.0.0.1:8123/fixture.html.

- Start midway down the page. Verify the saved full image has a single header, rows 0 through 44 in order and the footer. Check the original scroll position.
- Repeat at 1× and 2× display scale. Crop in both drag directions and test Escape.
- Try each shortcut, toggle themes, annotate, undo, paste a copied image and open a saved PNG.
- Change tabs during stitching and verify the capture stops and restores the page.

## Recorder · v0.2.0 preview

Use Chrome 116 or newer. Open **Record → Open recorder** in the popup. The recorder runs in its own tab. Keep that tab open until saving finishes. Opening the recorder again from the popup focuses the existing tab.

1. Choose **Screen** for a tab, window or display, or **Camera** for camera-only capture. Microphone and source audio start off. To include shared audio, enable it in CapKit and the browser picker where available.
2. Choose a source and grant permissions. The preview counts down for three seconds before recording starts. Press Escape in the recorder tab or click Cancel to release the source without saving a file. Chrome controls which sources are available. Use **Float controls** on supported browsers. When recording the whole display, the controls may appear in the result.
3. Pause and resume, download a PNG frame, or mark a timestamp, split point or ten-second exclusion. Undo removes the last note. Time spent paused does not count toward the timeline.
4. Stop from CapKit or the browser sharing indicator. Preview and download the original WebM. **Save notes** downloads a JSON sidecar. Splits and exclusions do not remove footage from the WebM. Review the original before sharing it.

CapKit requests WebM chunks every two seconds. A dedicated worker writes them to extension-local OPFS and saves a metadata checkpoint. The recorder lists partial files after interruptions. Recent chunks may be lost and partial playback is not guaranteed. Download important recordings before clearing browser data or uninstalling. Delete a saved recording with the trash button.

### Live recorder checks

- Close the popup, switch tabs, reopen the recorder and verify the running timer. Test browser stop, pause, resume, PNG capture and floating controls.
- Record each available source, including a camera. Verify microphone-only, source-only and mixed audio. Cancel a picker and deny microphone access, then confirm sharing ends.
- Check a 30-minute recording under Linux Wayland for memory growth, disk usage, audio sync and playback after download.
- Interrupt a disposable session and reopen the recorder to inspect saved chunks. Test short writes with the simulated storage tests in `npm test`.

## Video editor · v0.3 preview

Open **Record → Edit a local video**, or select **Edit video** beside a recording. For the standalone app run `pnpm editor`, or run `pnpm standalone` and open `CapKit-Editor.html` in Chromium. The extension and standalone app have separate local libraries.

- Drag the playhead, choose **Split**, then select a clip and use the trash button to remove it. Set in and out points to keep, delete or export a range. The step controls move 1/30 second.
- Recorder splits and exclusions are applied on open. If every frame was excluded the editor shows a warning and restores the source. **Restore original** reverses all cuts.
- **Save draft** stores the timeline and a source copy in this browser. Save before switching projects. Delete a draft to remove its local copy. The recorder original is managed separately.
- **Portable project** downloads a .capkit file containing the complete source, including excluded footage. Use this to move between apps. Share the rendered export instead when footage needs to be omitted.
- Export uses browser playback and MediaRecorder at up to 30 fps. Keep the editor visible until the download starts. WebM and MP4 availability depends on the browser. Output is buffered until completion, so long exports can consume substantial memory. Cuts and audio boundaries are approximate. Check the rendered file before sharing, especially near sensitive material.

## v0.4 CLI preview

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

```sh
pnpm capkit edit trim input.webm --from 00:05 --to 01:30 --output trimmed.mp4
pnpm capkit edit cut input.mp4 --remove 3-8,12-15 --output cut.webm
pnpm capkit export demo.capkit --output final.mp4
```

Times refer to the input timeline, including edits already stored in portable projects. Outputs use new paths and keep the original. FFmpeg re-encodes video and the first audio track if present. Boundaries are subject to source frame and sample timing.

For agents, invoke `node apps/cli/capkit.mjs` directly to avoid package-manager output. Commands produce one JSON result on stdout or an error on stderr. Use `--json` for structured help. Exit codes are 0 for success, 1 for runtime failure and 2 for usage errors. Run `npm test` for unit and local media tests and `npm run test:browser` for an isolated Chromium smoke test.

## v0.4.1 · Quality and storage

Recorder and editor settings are saved separately in each app. Start with Balanced for general screen recording. For text-heavy demos try 1080p at 24 fps. Check a short sample at the intended viewing size. Select Original to remove the resolution cap. Custom resolution sets the shorter edge in pixels and keeps aspect ratio within even-pixel rounding.

| Preset | Short edge | FPS cap | Video kbps | Audio kbps |
| --- | ---: | ---: | ---: | ---: |
| Tiny | 480 | 15 | 500 | 64 |
| Small | 720 | 24 | 1000 | 80 |
| Balanced | 1080 | 30 | 2500 | 96 |
| High | 1080 | 60 | 5000 | 128 |
| Ultra | 1440 | 60 | 10000 | 160 |

Browser bitrate and size figures are estimates. The editor checks the actual byte count when a maximum MB value is set and can retry once at a lower bitrate. A failed limit check keeps the source and skips the download. Video exports still run at playback speed and can use significant memory.

### CLI compression

```sh
pnpm capkit compress input.webm --target-size 25MB --resolution 720p --fps 24 --output share.mp4
pnpm capkit compress input.mp4 --preset balanced --output demo.webm
pnpm capkit compress input.mp4 --resolution original --crf 21 --audio-kbps 96 --output sharp.mp4
```

The CLI uses decimal KB, MB and GB. Choose one of `--crf`, `--video-kbps` or `--target-size`. A target size overrides the preset video bitrate. Two-pass software encoding reserves space for audio and container data, retries oversized results and publishes only files within the cap. For optional NVIDIA encoding use `--encoder nvenc` with MP4 and no size target. It requires a compatible FFmpeg build, device and driver.

### Local recording cleanup

Both deletion options default to off. **Find duplicates** compares file contents and labels matches for manual review. Storage figures are browser quota estimates, separate from total disk space.

- Enabling retention permanently removes completed recordings and notes older than the chosen age on future recorder launches, including unexported footage. Partial recordings and separate editor drafts are excluded.
- On browsers with a save picker, opening a completed recording directly from the recorder offers a one-project option to remove the original after **Export all**. It checks the saved bytes, duration and source identity. Removed footage is lost. Selection exports, ordinary browser downloads and CLI commands never trigger this option.

### Shared wallpapers

Add JPG, JPEG, PNG, WebP or SVG originals to `packages/assets/wallpapers/` with lowercase extensions and unique filenames before the extension. Run `pnpm assets:generate` with ImageMagick 7 installed to create missing 96 × 72 WebP previews in `packages/assets/wallpaper-thumbnails/`. Existing previews are preserved. To refresh one, remove its preview and run the command again. Rebuild the extension to update the gallery.
