# CapKit Design Studio

Explore CapKit before connecting browser capture APIs. The studio uses sample media and in-memory state. It never requests access to your screen, camera or microphone.

Run `pnpm install` and `pnpm dev` from the workspace root. Run `pnpm standalone` to build a self-contained `CapKit.html` that opens directly in a browser. Run `pnpm test` for the server rendering smoke check.

Try **Record → Start recording → Add marker → Stop**. The editor uses a 60-second animated sample regardless of session length. Move the playhead, split, delete a segment, then undo. Export preview reports the proposed output without writing media. Switch to Image editor to place numbered notes or arrows.

The theme button swaps the light and dark treatments of the studio and preview. The phone button limits the preview width. Reset clears the preview state.

See the [plan](plan.md) and [checklist](task.md).

## Screenshot extension · Chromium MV3

Run `npm run extension` after installing dependencies. Open `chrome://extensions`, enable Developer mode, click **Load unpacked** and select `apps/extension/dist`. For the ZIP distribution, extract it first and select the folder containing manifest.json. Reload the extension after rebuilding.

Use the toolbar popup on an HTTP or HTTPS page. Check assigned keys at `chrome://extensions/shortcuts` if another app uses a shortcut.

| Shortcut | Capture |
| --- | --- |
| Alt+Shift+V | Visible area |
| Alt+Shift+S | Region on a frozen screenshot. Escape retains the full viewport |
| Alt+Shift+F | Vertical page capture. Stay on the tab until the editor opens |

Choose Number or Arrow, click to annotate, then copy or save the PNG. Save before reloading or closing the editor. The editor consumes the temporary local copy on open. Unclaimed captures older than an hour are cleaned up on the next capture. The capkit.invalid URL is a local cache key only.

Full page uses the initial document height and visible width. Nested scroll regions stay at their current position. Dynamic content, sticky elements and scrollbars can affect the result. Limits are 60 screens, 32,767 output rows and 64 megapixels. Browser-internal pages and protected sites may reject capture.

### Browser checks

Serve the fixture with `python3 -m http.server 8123 --bind 127.0.0.1 --directory apps/extension` and open http://127.0.0.1:8123/fixture.html.

- Start midway down the page. Verify the saved full image has a single header, rows 0 through 44 in order and the footer. Check the original scroll position.
- Repeat at 1× and 2× display scale. Crop in both drag directions and test Escape.
- Try each shortcut, toggle themes, annotate, undo, paste a copied image and open a saved PNG.
- Change tabs during stitching and verify the capture stops and restores the page.
