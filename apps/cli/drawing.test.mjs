import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const extension = fileURLToPath(new URL("../extension/.output/chrome-mv3", import.meta.url));
const fixture = new URL("../extension/fixture.html", import.meta.url);

for (const scale of [1, 2]) {
  test(`unpacked screenshot editor at ${scale}x`, { timeout: 20000 }, async (t) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      deviceScaleFactor: scale,
      viewport: { width: 1000, height: 800 },
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    });
    t.after(() => context.close());
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const origin = new URL(worker.url()).host;
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(fixture.href);
    const png = await page.screenshot();
    // Use the worker's normal handoff without granting access to user tabs.
    const canvas = page.locator("canvas");
    async function openCapture(mode, bytes) {
      await worker.evaluate(async data => {
        const cache = await caches.open("captures");
        await cache.put("https://capkit.invalid/capture/test", new Response(data));
      }, new Uint8Array(bytes));
      await page.goto(`chrome-extension://${origin}/popup.html?mode=${mode}&key=test`);
      await canvas.waitFor();
    }
    await openCapture("visible", png);
    async function checkFit() {
      const { rect, area, w, h, vw, vh } = await canvas.evaluate(c => ({
        rect: c.getBoundingClientRect().toJSON(),
        area: c.parentElement.getBoundingClientRect().toJSON(),
        w: c.width, h: c.height, vw: innerWidth, vh: innerHeight,
      }));
      const fit = Math.min(area.width / w, area.height / h);
      assert.ok(Math.abs(rect.width - w * fit) < 1);
      assert.ok(Math.abs(rect.height - h * fit) < 1);
      assert.ok(Math.abs(rect.left + rect.width / 2 - vw / 2) < 1);
      assert.ok(rect.top >= area.top - 1 && rect.bottom <= area.bottom + 1 && area.bottom <= vh);
    }
    await checkFit();
    const click = name => page.getByRole("button", { name, exact: true }).click();
    const move = async (x, y) => {
      const r = await canvas.boundingBox();
      const [w, h] = await canvas.evaluate(c => [c.width, c.height]);
      await page.mouse.move(r.x + x * r.width / w, r.y + y * r.height / h, { steps: 4 });
    };
    async function drag(x, y, x2, y2, cancel = false) {
      await move(x, y);
      await page.mouse.down();
      await move(x2, y2);
      if (cancel) await page.keyboard.press("Escape");
      await page.mouse.up();
    }
    const pixel = (x, y) => canvas.evaluate((c, [x, y]) =>
      [...c.getContext("2d").getImageData(x, y, 1, 1).data], [x, y]);
    const blue = [38, 99, 255, 255];
    await click("Pen");
    await checkFit();
    await click("Blue");
    await click("9 px");
    await drag(100, 120, 350, 120, true);
    assert.ok(await page.getByRole("button", { name: "Undo" }).isDisabled());
    await drag(100, 120, 350, 120);
    assert.deepEqual(await pixel(200, 120), blue);
    await click("Rectangle");
    await click("Gold");
    await drag(400, 300, 150, 100);
    assert.deepEqual(await pixel(150, 200), [255, 206, 69, 255]);
    await click("Crop");
    if (scale === 1) await drag(50, 50, 500, 400);
    else await drag(500, 400, 50, 50);
    await click("Frame");
    await checkFit();
    assert.deepEqual(await pixel(198, 118), blue);
    await click("Switch theme");
    await click("Copy");
    await page.getByText("Copied PNG").waitFor();
    await page.evaluate(() => {
      window.pastedImage = new Promise(resolve => {
        document.addEventListener("paste", event => {
          resolve(event.clipboardData.files[0]);
        }, { once: true });
      });
    });
    await page.keyboard.press("ControlOrMeta+v");
    const download = page.waitForEvent("download");
    await click("Save PNG");
    const bytes = await readFile(await (await download).path());
    const inspect = data => page.evaluate(async data => {
      const image = await createImageBitmap(data ? new Blob([data]) : await window.pastedImage);
      const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d");
      ctx.drawImage(image, 0, 0);
      return [image.width, image.height, ...ctx.getImageData(148, 198, 1, 1).data];
    }, data);
    const expected = [546, 446, 255, 206, 69, 255];
    assert.deepEqual(await inspect(new Uint8Array(bytes)), expected);
    assert.deepEqual(await inspect(null), expected);
    await page.keyboard.press("Control+Shift+z");
    assert.equal(await canvas.evaluate(c => c.width), 546);
    await page.keyboard.press("Control+z");
    assert.equal(await canvas.evaluate(c => c.width), 1000 * scale + 96);
    await page.keyboard.press("Meta+z");
    assert.deepEqual(await pixel(248, 168), blue);
    assert.notDeepEqual(await pixel(198, 248), [255, 206, 69, 255]);
    await click("Undo");
    assert.ok(await page.getByRole("button", { name: "Undo" }).isDisabled());
    await page.setViewportSize({ width: 375, height: 800 });
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 375);
    await checkFit();
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(fixture.href);
    const tall = await page.screenshot({ fullPage: true });
    await openCapture("full", tall);
    await checkFit();
    assert.ok(await canvas.evaluate(c => c.height > 4500 && c.clientHeight < 720));
    await click("Wallpapers");
    await checkFit();
    await click("Wallpapers");
    await openCapture("region", png);
    await checkFit();
    await drag(50, 50, 250, 600);
    await checkFit();
    assert.deepEqual(await canvas.evaluate(c => [c.width, c.height]), [200, 550]);
  });
}


test("Design Studio supports keyboard undo", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL("../../CapKit.html", import.meta.url).href);
  await page.getByRole("button", { name: "Image editor" }).click();
  await page.locator(".drawing-layer").click();
  assert.ok(await page.getByRole("button", { name: "Undo" }).isEnabled());
  await page.keyboard.press("Control+z");
  assert.ok(await page.getByRole("button", { name: "Undo" }).isDisabled());
});
