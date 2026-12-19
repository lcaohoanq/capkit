import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { screenshot, recording } from "./browser.mjs";
test("isolated Chromium fixture at desktop and phone sizes", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "capkit-browser-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const html = await readFile(
    new URL("../extension/fixture.html", import.meta.url),
    "utf8",
  );
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({
      viewport,
      isMobile: viewport.width < 500,
    });
    await page.route("**/*", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<meta name="viewport" content="width=device-width">' + html,
      }),
    );
    await page.goto("https://fixture.invalid/");
    const capture = (name, options) =>
      screenshot(page, {
        output: join(dir, name + viewport.width + ".png"),
        ...options,
      });
    assert.equal((await capture("viewport", {})).width, viewport.width);
    assert.ok(
      (await capture("page", { "full-page": true })).height > viewport.height,
    );
    assert.equal((await capture("region", { region: "4,8,90,50" })).width, 90);
    assert.ok((await capture("element", { element: "header" })).height > 0);
    const run = recording(page, dir, viewport);
    await run({ action: "start" });
    await page.waitForTimeout(500);
    await run({ action: "pause" });
    await run({ action: "resume" });
    await run({ action: "marker", arg: "resume" });
    await page.waitForTimeout(500);
    const result = await run({
      action: "stop",
      opts: { output: join(dir, viewport.width + ".webm") },
    });
    assert.ok(result.durationMs > 0);
    await page.close();
  }
});
