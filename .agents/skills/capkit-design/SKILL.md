---
name: capkit-design
description: Design or review CapKit popup, recording controls, editor, library and settings against the approved React Design Studio. Skip for capture internals, CLI and unrelated UI.
---

Use apps/playground/main.tsx and its style.css as the visual reference. Open the matching screen with npm run dev or build the local preview with npm run standalone. Keep the prototype interactive with sample data.

Reuse Brand, IconButton and Toggle from packages/ui where appropriate. Use tokens.css for the neutral surfaces, text contrast and mint action color. Keep one prominent primary action. Pair selected colors with a check or pressed state. Reserve red for recording, destructive actions and errors.

Keep the popup near 378px wide. Preserve the compact mode rows with an icon, label and one line of guidance. In editors leave space for the media and keep tools reachable when the document scrolls. Give icon buttons accessible names and expose state changes to keyboard and screen reader users.

Check both themes, narrow widths, keyboard focus and disabled controls. Walk the relevant workflow through success, cancellation and error. For real capture screens verify that placeholder actions and sample media stay in the playground.

For screenshot backgrounds use the bundled `apps/extension/public/wallpapers` gallery. Keep wallpaper choices local and include the selected background in both the canvas preview and exported PNG.
