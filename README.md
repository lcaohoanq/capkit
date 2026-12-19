# CapKit Design Studio

Explore CapKit before connecting browser capture APIs. The studio uses sample media and in-memory state. It never requests access to your screen, camera or microphone.

Run `pnpm install` and `pnpm dev` from the workspace root. Run `pnpm standalone` to build a self-contained `CapKit.html` that opens directly in a browser. Run `pnpm test` for the server rendering smoke check.

Try **Record → Start recording → Add marker → Stop**. The editor uses a 60-second animated sample regardless of session length. Move the playhead, split, delete a segment, then undo. Export preview reports the proposed output without writing media. Switch to Image editor to place numbered notes or arrows.

The theme button swaps the light and dark treatments of the studio and preview. The phone button limits the preview width. Reset clears the preview state.

See the [plan](plan.md) and [checklist](task.md).
