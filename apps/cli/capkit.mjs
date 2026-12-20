#!/usr/bin/env node
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { edit, usage } from "./media.mjs";
import { launch, screenshot } from "./browser.mjs";
import { request, worker } from "./sessions.mjs";
const help = `CapKit CLI · Node 22.18+
capture URL --output FILE.png [--full-page | --element SELECTOR | --region X,Y,W,H]
record start URL [--session NAME] [--headed]
record status | pause | resume | marker LABEL | click SELECTOR | goto URL | discard
record capture --output FILE.png
record stop --output FILE.webm
edit trim VIDEO --from SS --to MM:SS --output FILE.mp4
edit cut VIDEO --remove 3-8,12-15 --output FILE.webm
export PROJECT.capkit --output FILE.mp4
compress VIDEO --output FILE.mp4 [--target-size 25MB | --crf 23 | --video-kbps 2500]
Edit, export and compress support .webm, .mp4 and .mov outputs.
Video options: --preset tiny|small|balanced|high|ultra --resolution original|720p|HEIGHT
--fps 24 --audio-kbps 96 --encoder software|nvenc
Use --session NAME on every recording command (default: default).
Capture and start accept --viewport 1280x720 and --mobile.
All commands accept --json. Existing files are preserved.`;
async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "_worker") {
    await worker(args[1], args[2]);
    return;
  }
  let parsed;
  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: Object.fromEntries([
        ...[
          "output",
          "session",
          "element",
          "region",
          "viewport",
          "from",
          "to",
          "remove",
          "target-size",
          "crf",
          "video-kbps",
          "audio-kbps",
          "resolution",
          "fps",
          "preset",
          "encoder",
        ].map((k) => [k, { type: "string" }]),
        ...["help", "full-page", "mobile", "headed", "json"].map((k) => [
          k,
          { type: "boolean" },
        ]),
      ]),
    });
  } catch (e) {
    usage(e.message);
  }
  const {
    values: opts,
    positionals: [cmd, action, arg, ...rest],
  } = parsed;
  if (!cmd || opts.help || cmd === "help") return opts.json ? { help } : help;
  if (rest.length || (arg && cmd !== "record" && cmd !== "edit"))
    usage("Unexpected arguments");
  if (opts.output) opts.output = resolve(opts.output);
  if (cmd === "capture") {
    const { page, browser } = await launch(action, opts);
    try {
      return await screenshot(page, opts);
    } finally {
      await browser.close();
    }
  }
  if (cmd === "record") {
    if (
      ![
        "start",
        "status",
        "pause",
        "resume",
        "marker",
        "stop",
        "discard",
        "click",
        "capture",
        "goto",
      ].includes(action)
    )
      usage("Unknown recording command");
    if (!["start", "marker", "click", "goto"].includes(action) && arg)
      usage("Unexpected argument");
    if (action === "start" && !arg) usage("Expected a starting URL");
    return request({ action, arg, opts });
  }
  if (cmd === "edit" && ["cut", "trim"].includes(action))
    return edit(arg, action, opts);
  if (cmd === "export" || cmd === "compress")
    return edit(action, "export", opts);
  usage("Unknown command. Run capkit --help.");
}
try {
  const result = await main();
  if (result)
    console.log(
      typeof result === "string"
        ? result
        : JSON.stringify({ ok: true, ...result }),
    );
} catch (e) {
  console.error(
    JSON.stringify({ ok: false, code: e.code || "FAILED", error: e.message }),
  );
  process.exitCode = e.code === "USAGE" ? 2 : 1;
}
