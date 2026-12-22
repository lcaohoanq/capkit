import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const extension = fileURLToPath(new URL("../extension/.output/chrome-mv3", import.meta.url));

// The toolbar popup is a separate Chromium target, outside Playwright's tab list.
async function openPopup(context, page, worker) {
  const client = await context.newCDPSession(page);
  const browser = await context.browser().newBrowserCDPSession();
  const { targetInfos } = await client.send("Target.getTargets", { filter: [{ type: "tab" }] });
  const tab = targetInfos.find(t => t.url === page.url());
  await browser.send("Extensions.triggerAction", {
    id: new URL(worker.url()).host, targetId: tab.targetId,
  });
  const popup = new URL("popup.html", worker.url()).href;
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    const targets = await client.send("Target.getTargets");
    target = targets.targetInfos.find(t => t.url === popup);
    if (!target) await page.waitForTimeout(50);
  }
  assert.ok(target, "Toolbar popup did not open");
  const { sessionId } = await client.send("Target.attachToTarget", { targetId: target.targetId });
  let sequence = 0;
  return async expression => {
    const id = ++sequence;
    const response = new Promise(resolve => {
      function receive(event) {
        const data = JSON.parse(event.message);
        if (event.sessionId !== sessionId || data.id !== id) return;
        client.off("Target.receivedMessageFromTarget", receive);
        resolve(data.result);
      }
      client.on("Target.receivedMessageFromTarget", receive);
    });
    await client.send("Target.sendMessageToTarget", {
      sessionId,
      message: JSON.stringify({
        id, method: "Runtime.evaluate", params: { expression, userGesture: true },
      }),
    });
    const result = await response;
    assert.equal(result.exceptionDetails, undefined, result.result.description);
    return result.result.value;
  };
}

for (const mode of ["visible", "full"]) {
  test(`popup copies ${mode} PNG without opening a tab`, { timeout: 30000 }, async t => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      viewport: { width: 900, height: 720 },
      args: [
        "--enable-unsafe-extension-debugging",
        `--disable-extensions-except=${extension}`,
        `--load-extension=${extension}`,
      ],
    });
    t.after(() => context.close());
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const page = context.pages()[0];
    const fixture = await readFile(new URL("../extension/fixture.html", import.meta.url));
    await page.route("https://fixture.invalid/", route =>
      route.fulfill({ contentType: "text/html", body: fixture }));
    await page.goto("https://fixture.invalid/");
    const height = await page.evaluate(() => {
      scrollTo(0, 400);
      window.pasted = new Promise(resolve => {
        document.addEventListener("paste", e => resolve(e.clipboardData.files[0]), { once: true });
      });
      return document.scrollingElement.scrollHeight;
    });
    const editorKey = await worker.evaluate(async () => {
      const cache = await caches.open("captures");
      const key = "https://capkit.invalid/capture/editor?time=" + Date.now();
      await cache.put(key, new Response("editor"));
      await cache.put(key + "&copy=" + crypto.randomUUID(), new Response("abandoned"));
      return key;
    });
    const popup = await openPopup(context, page, worker);
    for (let i = 0; i < 50 && !await popup('!!document.querySelector(".primary")'); i++)
      await page.waitForTimeout(50);
    if (mode === "full") await popup('document.querySelectorAll(".choice")[1].click()');
    await popup('document.querySelector(".primary").click()');
    let status;
    for (let i = 0; i < 150; i++) {
      await page.waitForTimeout(100);
      status = await popup('document.querySelector("[role=status]").textContent');
      if (!status.startsWith("Capturing")) break;
    }
    assert.equal(status, "Copied PNG to clipboard.");
    assert.equal(context.pages().length, 1);
    assert.equal(await page.evaluate(() => scrollY), 400);
    const remaining = await worker.evaluate(async () =>
      (await (await caches.open("captures")).keys()).map(request => request.url));
    assert.deepEqual(remaining, [editorKey]);
    const popupOpen = () => worker.evaluate(async () =>
      (await chrome.runtime.getContexts({ contextTypes: ["POPUP"] })).length > 0);
    for (let i = 0; i < 30 && await popupOpen(); i++) await page.waitForTimeout(50);
    assert.equal(await popupOpen(), false);
    await page.keyboard.press("ControlOrMeta+v");
    const result = await page.evaluate(async () => {
      const file = await window.pasted;
      const image = await createImageBitmap(file);
      const ctx = new OffscreenCanvas(image.width, image.height).getContext("2d");
      ctx.drawImage(image, 0, 0);
      return [file.type, image.width, image.height, ...ctx.getImageData(500, 10, 1, 1).data];
    });
    assert.deepEqual(result, ["image/png", 900, mode === "full" ? height : 720, 85, 228, 172, 255]);
  });
}
