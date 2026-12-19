# CapKit

Read plan.md for product scope and task.md for verification status. Keep changes focused on the requested milestone. Preserve local-first operation and request browser access only for a user-initiated capture.

For UI work use .agents/skills/capkit-design/SKILL.md. Keep apps/playground usable without extension APIs. The real Chromium extension lives in apps/extension. Share tokens and primitives through packages/ui.

Run npm test and npm run build from the root. For capture changes also exercise the unpacked extension using the README checklist when Chromium is available. Report untested browser behavior separately from build results. Edit source files, never generated dist bundles.

## Phase completion

Before editing, create and switch to a dedicated branch from the intended base, or continue on the existing branch for the same task. Never commit or push directly to main. Use a pull request for changes to main. Release scripts must not update main.

After each completed phase, run the relevant checks, review the staged diff, commit the phase changes and push the current branch to origin. Keep unrelated changes and generated artifacts out of the commit. Verify the remote commit and report any failed checks or push failures. Never force-push to resolve divergence.
