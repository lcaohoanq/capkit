import { join } from "node:path";
import { assemble, publish, usage } from "./media.mjs";
export function dimensions(spec = "1280x720") {
  const [width, height] = spec.split("x").map(Number);
  if (
    !/^\d+x\d+$/.test(spec) ||
    Math.min(width, height) < 1 ||
    Math.max(width, height) > 8192
  )
    usage("Expected --viewport WIDTHxHEIGHT (1–8192)");
  return { width, height };
}
export function address(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    usage("Provide an HTTP or HTTPS URL");
  }
  if (!["http:", "https:"].includes(url.protocol))
    usage("Only HTTP and HTTPS URLs are supported");
  return url.href;
}
export async function launch(url, opts) {
  const viewport = dimensions(opts.viewport);
  const href = address(url);
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    headless: !opts.headed,
    timeout: 15000,
  });
  try {
    const context = await browser.newContext({
      viewport,
      isMobile: !!opts.mobile,
      hasTouch: !!opts.mobile,
      acceptDownloads: false,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(href, { waitUntil: "load" });
    return { browser, page, viewport };
  } catch (error) {
    await browser.close();
    throw error;
  }
}
export async function screenshot(page, opts) {
  if (!opts.output?.endsWith(".png")) usage("Provide --output FILE.png");
  if ([opts.region, opts.element, opts["full-page"]].filter(Boolean).length > 1)
    usage("Choose one of --full-page, --region or --element");
  let clip;
  if (opts.region) {
    const [x, y, width, height] = opts.region.split(",").map(Number);
    if (!/^\d+,\d+,\d+,\d+$/.test(opts.region) || width <= 0 || height <= 0)
      usage("Expected --region X,Y,WIDTH,HEIGHT");
    clip = { x, y, width, height };
  }
  return publish(opts.output, async (path) => {
    const png = opts.element
      ? await page.locator(opts.element).screenshot({ path })
      : await page.screenshot({ path, fullPage: !!opts["full-page"], clip });
    return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
  });
}
export function recording(
  page,
  dir,
  viewport,
  clock = () => performance.now(),
) {
  const segments = [],
    markers = [];
  let since = null,
    elapsed = 0;
  const time = () =>
    Math.round(elapsed + (since === null ? 0 : clock() - since));
  async function resume() {
    if (since !== null) usage("Session is already recording");
    const name = "clip-" + segments.length + ".webm";
    await page.screencast.start({ path: join(dir, name), size: viewport });
    segments.push(name);
    since = clock();
  }
  async function pause() {
    if (since === null) usage("Session is paused");
    elapsed = time();
    since = null;
    await page.screencast.stop();
  }
  return async function execute({ action, arg, opts }) {
    switch (action) {
      case "start":
      case "resume":
        await resume();
        break;
      case "pause":
        await pause();
        break;
      case "marker":
        markers.push({ atMs: time(), label: arg || "Marker" });
        break;
      case "click":
        if (!arg) usage("Provide a selector");
        await page.locator(arg).click();
        break;
      case "goto":
        await page.goto(address(arg));
        break;
      case "capture":
        return screenshot(page, opts);
      case "stop": {
        if (!opts.output?.endsWith(".webm"))
          usage("Provide --output FILE.webm");
        if (since !== null) await pause();
        const result = await assemble(dir, segments, opts.output);
        return { ...result, state: "stopped", markers };
      }
      case "discard":
        return { state: "discarded" };
      case "status":
        break;
      default:
        usage("Unknown recording command");
    }
    return {
      state: since === null ? "paused" : "recording",
      elapsedMs: time(),
      markers: [...markers],
    };
  };
}
