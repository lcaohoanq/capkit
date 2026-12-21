# CapKit Vanilla

Load this folder directly in Chromium 116 or later. The extension uses Manifest V3, HTML, CSS, JavaScript modules and local images. There are no dependencies, build commands or remote services.

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the folder containing `manifest.json`.
3. Pin CapKit Vanilla and open it on a web page. After editing the source, reload the extension.

A different unpacked folder can have a different extension ID and storage area. To move edits between installations, download a **Portable project** from the original editor and open it here. Keep the old installation until you have saved your media.

## Screenshots

Choose **Visible area** (Alt+Shift+V), **Full page** (Alt+Shift+F) or **Select region** (Alt+Shift+S). Resolve shortcut conflicts in `chrome://extensions/shortcuts`. Browser pages and protected sites can block capture.

Drag in either direction on a frozen screenshot. Escape cancels cropping. Click to add numbers or arrows. Use **Frame** for padding and rounded corners, then pick a color, a bundled wallpaper or an image file. Copy or save the PNG before closing the tab.

Stay on the source tab during full-page capture. CapKit stitches the initial page height at the visible width and restores the original scroll position. Nested scrolling areas keep their position. Dynamic pages can cause seams. Limits are 60 screens, 32,767 rows and 64 megapixels. Temporary captures use local Cache Storage and are consumed on open. The next capture clears unclaimed images older than an hour.

## Recording

Choose **Record → Open recorder** and keep the recorder tab open. Choose Screen for a tab, window or display, or Camera for camera-only capture. Microphone and shared audio are optional. Enable audio in the browser picker where available. Press Escape during the three-second countdown to cancel.

Pause, resume, save a PNG frame, add markers, split, exclude the last ten seconds or undo a note. Float the controls where supported. Stop in CapKit or via the browser sharing indicator. The recording library offers playback, editing, WebM download, JSON notes, duplicate detection and deletion.

The recorder writes chunks to browser-private storage every two seconds. Interrupted files may be incomplete. Retention defaults to Never. Enabling it permanently removes old completed recordings and notes on future launches, including unexported recordings. Saved editor drafts are separate. Download important files before uninstalling or clearing browser data.

## Video editing

Open **Record → Edit a local video**, drag in a video or .capkit file, or choose **Edit video** on a recording. Scrub, step by 1/30 second, zoom, split, delete clips, set in and out points, keep or delete a selection, undo, redo or restore the original. **Save draft** stores the timeline and a media copy on this device.

**Original recordings and portable projects contain excluded footage.** Review the rendered export before sharing. Playback-based cuts and audio boundaries are approximate.

Export a selection or the full edit. WebM is the default. MP4 and MOV depend on Chromium codec support. MOV uses H.264 and AAC when available, otherwise stereo PCM adds about 11.5 MB per minute. The local MOV writer supports Chromium’s fragmented output up to 4 GB. Keep the editor visible during export. Output is buffered in memory.

Recording and export have separate quality presets, resolution, frame rate and bitrate settings. A maximum MB limit can trigger one lower-bitrate retry. Oversized results are withheld. For completed recorder originals, browsers with a save picker offer optional deletion after a full export passes byte, duration and source checks.

## Manual checks

- Test visible, reverse-drag region and full-page PNGs at 1× and 2×. Check sticky headers, scroll restoration, annotations, clipboard, themes and Escape. Switch tabs during stitching to test interruption.
- Test camera, tab, window and display sharing with and without audio. Check cancellation, pause, floating controls, browser stop, recovery and playback after a long recording.
- Split a local clip twice, delete the middle, preview the join, undo and redo. Reopen a draft and a portable project. Export each available format, cancel and retry, and compare duration and audio sync with the retained clips.
