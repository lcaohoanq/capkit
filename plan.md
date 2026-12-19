# CapKit product plan

CapKit is a local-first Chromium extension and standalone web editor. People can capture a page, record a workflow, and cut a long session down to the moments worth sharing. Agents can perform the same operations through optional tools.

Use [the implementation checklist](task.md) to track work. Versions below describe proposed milestones.

## First usable release

The first release spans v0.1 through v0.3. It should handle three everyday workflows.

- Capture a viewport, a selected region, or an entire scrolling page. Preview the result, then copy or download a PNG.
- Record a tab, window, or screen. Pause during waits, mark important moments, and undo a mistake by excluding the previous ten seconds. Stop into an editor with those decisions already applied.
- Open a local video in the standalone editor without installing the extension. Trim the ends, split at the playhead, delete a section, and export the remaining footage as one video.

**Acceptance scenario.** Record 15 minutes with audio. Keep 01:00–02:00 and 10:00–12:00. Preview the join, undo and redo the cut, reopen the draft, and export. The output should play for three minutes with synchronized audio and no gap. The original should still play for 15 minutes.

## Architecture

Use a pnpm workspace with Turborepo and TypeScript. Build the Manifest V3 extension with WXT. Share React and Tailwind components between the extension editor and standalone web app. Add packages as their first consumers appear.

| Boundary | Responsibility |
| --- | --- |
| Extension | Permission requests, page scrolling and stitching, source selection, recording controls and status |
| Web editor | Local file import, project recovery, preview and export without extension APIs |
| Shared core | Versioned project format, time calculations, edit commands, validation and undo |
| Media adapters | Browser capture, storage, decoding, encoding and file output |
| Automation | Playwright-managed browser, CLI, agent skill and MCP tools |

### Long recordings

Keep recording independent of the popup. Use a persistent recording context appropriate to the selected source. Write MediaRecorder chunks incrementally to origin-private file storage (OPFS) and checkpoint project metadata in IndexedDB. Track available space and surface interruptions. Test recovery with real recordings because individual chunks may depend on earlier data.

Keep source media immutable. Represent each retained segment by source ID and start-inclusive, end-exclusive timestamps in integer microseconds. A split creates two adjacent ranges. Deleting a range closes the gap. Store markers in source time and map them to the edited timeline for preview. Export only the retained ranges.

Prototype cuts between keyframes before committing to a media library. Evaluate WebCodecs and Mediabunny for bounded-memory processing. Start with WebM, offer MP4 only when supported, and report unsupported combinations before export. Measure memory, elapsed time, output duration and audio drift on long samples.

Extension and website storage are separate. Open new recordings in the extension editor. Support explicit file import in the web editor and a portable project bundle for moving editable drafts between them.

### Privacy and automation

Core workflows require no account, backend or media upload. Request permissions at the point of use, show an active recording indicator and stop media tracks when finished. Explain that excluded footage remains in the draft. Let users delete originals and review exports before sharing.

Start automation in an isolated Playwright browser. Define commands and structured results once, then expose them through the CLI and MCP. The skill teaches agents to select tools, use test data and verify artifacts. Existing browser access is a later, opt-in integration with scoped consent and revocation. Preserve browser permission prompts.

## Delivery sequence

| Version | Outcome |
| --- | --- |
| v0.0 | Review the interactive Design Studio with simulated capture and editing |
| v0.1 | Capture and export screenshots reliably |
| v0.2 | Record long sessions and mark edits during capture |
| v0.3 | Edit locally in either app and export a verified cut |
| v0.4 | Automate capture and editing through the CLI |
| v0.5 | Run a complete demonstration from an agent prompt |
| v0.6 | Expose tested operations through MCP |
| v0.7 | Generate editable guides and bug reports from recorded steps |
| v0.8 | Connect to an explicitly authorized existing tab |
| v0.9 | Evaluate replay, cursor zoom and additional editing tools |
| v1.0 | Publish tested builds, support limits and privacy documentation |

Keep automatic zoom, captions, multi-track production and cloud sharing outside the first release. [Recordly](https://github.com/webadderallorg/Recordly) is a reference for timeline interactions. Prioritize quick cuts and recovery over visual effects.
