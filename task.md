# CapKit implementation checklist

Follow the [product plan](plan.md). Check an item when its behavior has been verified. Record the test or sample artifact in the implementing pull request.

## v0.0 — Design Studio

- [x] Build a React playground with theme switching, original SVG artwork and reusable controls.
- [x] Prototype popup, toolbar, editors, library and settings with sample media.
- [x] Render all eight previews in both themes and build a standalone HTML file.
- [ ] Review desktop and narrow layouts, keyboard navigation and timeline interactions in Chromium.

## v0.1 — Screenshot extension

The MV3 build uses WXT and the React module. See the README for live Chromium checks. Browser-dependent tasks remain open pending verification.

- [ ] Initialize pnpm, Turborepo, TypeScript, WXT, React and Tailwind. Document how to load the unpacked extension.
- [ ] Add lint, type checks, Vitest and a Playwright extension smoke test to CI.
- [ ] Build a local fixture with sticky headers, lazy images, nested scrolling and a fine grid for spotting seams.
- [ ] Capture the visible tab on user action and explain restricted-page failures.
- [ ] Implement region selection with Escape to cancel and accurate cropping at different zoom and display scales.
- [ ] Scroll and stitch full pages, suppress repeated fixed elements, bound infinite scrolling and handle canvas size limits.
- [ ] Restore scroll position and page styles on success, cancellation and error.
- [ ] Preview, copy and download PNGs. Verify dimensions and seams at 1× and 2× display scale.
- [ ] Prototype a non-keyframe video cut with audio and document codec, memory and export constraints before choosing the media stack.

## v0.2 — Recording

The preview includes a dedicated recorder tab, optional floating controls and local WebM storage. Automated tests cover timing, permission failures and simulated storage faults. Keep live checks open until verified in Chromium.

- [ ] Define recording states, session IDs and cleanup rules. Verify that closing the popup leaves recording active.
- [ ] Support tab, window and display selection. Test permission denial, picker cancellation and browser-initiated stop.
- [ ] Add optional microphone, supported source audio and camera input. Explain unavailable sources.
- [ ] Persist ordered chunks and checkpoints. Test low disk space, interrupted writes and recovery after restart.
- [ ] Provide elapsed time, pause, resume, stop and screenshot controls. Keep screenshots independent of recording.
- [ ] Add markers, split points and reversible exclusion of the last ten seconds. Test exclusions near the start and after a pause.
- [ ] Run a 30-minute recording on Chromium under Linux Wayland. Log memory growth, disk usage and audio sync.

## v0.3 — Shared editor and first usable release

The shared editor has a browser-native export preview. Automated timeline tests verify the 15-minute edit decision and portable bundle data. Live playback, audio sync, file transfer and offline checks remain open.

- [x] Define a versioned project schema and test source-to-timeline mapping, adjacent cuts, invalid ranges and undo/redo.
- [ ] Open completed recordings in the extension editor and local files in the standalone web editor.
- [ ] Build a single timeline with scrubbing, zoom, frame stepping, markers and trim handles.
- [ ] Split at the playhead, delete a selection, close gaps and preview across joins.
- [ ] Save drafts locally, list projects, show storage usage and support explicit deletion of source media.
- [ ] Round-trip a portable project bundle between apps and report missing media clearly.
- [ ] Export a full edit or selection to WebM with progress, cancellation and retry. Detect MP4 support before offering it.
- [ ] Run the 15-minute acceptance scenario in the plan. Verify output duration, audio sync, excluded frames and unchanged source.
- [ ] Verify both editors can process local media without transmitting it.

## v0.4 — CLI and managed browser

- [x] Define JSON results, exit codes, output paths and session lifecycle for capture, record, edit and export.
- [ ] Launch an isolated Playwright session. Capture a page, region and element at desktop and mobile sizes.
- [ ] Keep recording alive across CLI calls. Test marker, pause, resume, stop and abandoned-session cleanup.
- [x] Apply the shared edit commands from the CLI and compare the output with the editor fixture.

## v0.4.1 — Video quality and storage

- [x] Test preset budgets, aspect ratios, codec fallback and size estimates.
- [x] Verify MOV, MP4 and WebM target-size exports and failure without publishing oversized files.
- [x] Check constant-quality text output and compare file sizes on a moving test pattern.
- [x] Test retention eligibility, quota warnings, duplicate comparison and saved-file verification.
- [ ] Verify browser recording constraints, export retry, cancellation and opt-in deletion on disposable recordings in Chromium.
- [ ] Benchmark optional NVENC on compatible hardware.

## v0.5 — Agent skill

- [ ] Write skills/capkit/SKILL.md with prerequisites, command discovery, test-data guidance and local output verification.
- [ ] Add prompt examples for responsive screenshots, a recorded demo and trimming an existing file.
- [ ] Run an agent against the local fixture from a clean checkout. Verify the requested artifacts and confirm no upload occurred.

## v0.6 — MCP

- [ ] Wrap tested CLI operations with typed tool schemas, structured errors and cancellation.
- [ ] Restrict file operations to authorized paths and isolate concurrent sessions.
- [ ] Repeat the agent demo through MCP and compare results with the CLI run.

## v0.7 — Step documentation

- [ ] Capture opted-in clicks and navigation with timestamps. Omit typed values and filter sensitive URLs.
- [ ] Generate editable steps with screenshots, redaction controls and expected/actual result fields.
- [ ] Export Markdown and a ZIP with working relative links. Verify private fixture data is absent.

## v0.8 — Existing browser

- [ ] Design an authenticated local bridge with per-tab consent, visible status and revocation.
- [ ] Test rejection of unpaired clients, expired sessions and requests outside the approved tab.

## v0.9 — Optional enhancements

- [ ] Prototype a bounded opt-in replay buffer and verify expired media is discarded.
- [ ] Evaluate suggested cursor zoom, segment speed, mute, blur and image annotations against real demo workflows.

## v1.0 — Release

- [ ] Publish a tested browser, OS, audio and codec compatibility matrix with known limitations.
- [ ] Review extension permissions, keyboard accessibility, privacy disclosures and dependency licenses.
- [ ] Verify clean installation, upgrade, draft migration and recovery across release builds.
- [ ] Prepare versioned extension, standalone editor, CLI, skill and MCP release instructions.
