import { strip } from "./geometry.js";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let busy = false,
  last = 0;
async function frame(tab) {
  await wait(Math.max(0, 600 - (Date.now() - last)));
  async function check() {
    const [current] = await chrome.tabs.query({
      windowId: tab.windowId,
      active: true,
    });
    if (
      current?.id !== tab.id ||
      (current.url && tab.url && current.url !== tab.url)
    )
      throw Error("Tab changed. Capture cancelled.");
  }
  await check();
  last = Date.now();
  const png = await chrome.tabs.captureVisibleTab(tab.windowId, {
    format: "png",
  });
  await check();
  return (await fetch(png)).blob();
}
// Runs in the isolated world. A watchdog restores the page if the worker exits.
async function scrollPage(action, goal) {
  const root = document.scrollingElement;
  if (action === "reset") {
    globalThis.capkitSession?.restore();
    return;
  }
  if (action === "start") {
    globalThis.capkitSession?.restore();
    const x = scrollX,
      y = scrollY;
    const style = document.createElement("style");
    style.textContent =
      "html,body{scroll-behavior:auto!important;scroll-snap-type:none!important;overflow-anchor:none!important}";
    document.documentElement.append(style);
    const hidden = new Map();
    const floating = [...document.body.querySelectorAll("*")].filter((el) =>
      ["fixed", "sticky"].includes(getComputedStyle(el).position),
    );
    const session = (globalThis.capkitSession = {
      restore() {
        clearTimeout(session.timer);
        for (const [el, [value, priority]] of hidden)
          el.style.setProperty("opacity", value, priority);
        scrollTo({ left: x, top: y, behavior: "instant" });
        style.remove();
        delete globalThis.capkitSession;
      },
      floating,
      hidden,
    });
  }
  const session = globalThis.capkitSession;
  if (!session) throw Error("Capture session expired");
  clearTimeout(session.timer);
  session.timer = setTimeout(session.restore, 12000);
  scrollTo({ left: 0, top: goal, behavior: "instant" });
  await new Promise((resolve) => setTimeout(resolve, 230));
  if (goal > 0)
    for (const el of session.floating) {
      if (session.hidden.has(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= innerHeight) continue;
      if (rect.height > innerHeight * 0.65) continue;
      session.hidden.set(el, [
        el.style.getPropertyValue("opacity"),
        el.style.getPropertyPriority("opacity"),
      ]);
      el.style.setProperty("opacity", "0", "important");
    }
  await new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );
  return {
    top: scrollY,
    total: root.scrollHeight,
    viewport: innerHeight,
    width: innerWidth,
  };
}
async function full(tab) {
  const run = async (action, y = 0) => {
    const [response] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrollPage,
      args: [action, y],
    });
    return response.result;
  };
  try {
    let info = await run("start");
    const { total, viewport, width } = info;
    if (total > viewport * 60)
      throw Error("Page exceeds 60 screens. Try a smaller region.");
    let canvas,
      covered = 0,
      pixels;
    while (covered < total) {
      if (info.viewport !== viewport || info.width !== width)
        throw Error("Window resized. Please retry.");
      const blob = await frame(tab);
      const image = await createImageBitmap(blob);
      try {
        if (!canvas) {
          pixels = image.height;
          const height = Math.round((total * pixels) / viewport);
          if (height > 32767 || height * image.width > 64000000)
            throw Error("Page too large. Zoom out or capture a region.");
          canvas = new OffscreenCanvas(image.width, height);
        }
        if (image.width !== canvas.width || image.height !== pixels)
          throw Error("Display scale changed.");
        const { source, start, height } = strip(
          info.top,
          covered,
          total,
          viewport,
          pixels,
        );
        canvas
          .getContext("2d")
          .drawImage(
            image,
            0,
            source,
            image.width,
            height,
            0,
            start,
            image.width,
            height,
          );
      } finally {
        image.close();
      }
      covered = Math.min(total, info.top + viewport);
      if (covered < total) info = await run("next", covered);
    }
    return canvas.convertToBlob();
  } finally {
    await run("reset").catch(() => {});
  }
}
async function capture(mode, target, copy = false) {
  if (busy) return { error: "Capture in progress. Please wait." };
  busy = true;
  let url;
  try {
    const tab =
      target ??
      (
        await chrome.tabs.query({
          active: true,
          lastFocusedWindow: true,
        })
      )[0];
    if (tab?.id == null)
      throw Error("No active tab. Focus the page and retry.");
    if (tab.url?.startsWith(chrome.runtime.getURL("popup.html?"))) {
      const key = new URL(tab.url).searchParams.get("key");
      if (mode === "region" && key) {
        const handled = await chrome.runtime
          .sendMessage({ action: "crop", key })
          .catch(() => false);
        if (handled) return;
      }
      throw Error(
        "Switch back to the original website to start a new capture.",
      );
    }
    // activeTab can allow capture even when query omits the URL.
    if (tab.url && !/^(https?|file):/.test(tab.url))
      throw Error(
        "Browser pages are restricted. Switch to a website and try again.",
      );
    const popupIds = copy
      ? (await chrome.runtime.getContexts({ contextTypes: ["POPUP"] })).map(p => p.contextId)
      : [];
    if (copy && !popupIds.length) return { error: "Capture popup closed." };
    const blob = mode === "full" ? await full(tab) : await frame(tab);
    const id = crypto.randomUUID();
    const cache = await caches.open("captures");
    const prefix = "https://capkit.invalid/capture/";
    for (const request of await cache.keys())
      if (
        Date.now() - Number(new URL(request.url).searchParams.get("time")) >
        3600000
      )
        await cache.delete(request);
    const params = new URLSearchParams({ time: String(Date.now()) });
    for (const popupId of popupIds) params.append("copy", popupId);
    const key = id + "?" + params;
    await cache.put(
      prefix + key,
      new Response(blob, { headers: { "Content-Type": "image/png" } }),
    );
    if (copy) {
      // The popup may have closed while stitching, even before another popup opened.
      const owners = await chrome.runtime.getContexts({ contextIds: popupIds });
      if (!owners.length) {
        await cache.delete(prefix + key);
        return { error: "Capture popup closed." };
      }
      return { key };
    }
    url = "popup.html?" + new URLSearchParams({ mode, key });
  } catch (error) {
    if (copy) return { error: error.message };
    url = "popup.html?" + new URLSearchParams({ error: error.message });
  } finally {
    busy = false;
  }
  await chrome.tabs.create({ url: chrome.runtime.getURL(url) });
}
export function registerCapture() {
  chrome.commands.onCommand.addListener(capture);
  chrome.runtime.onMessage.addListener((mode, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (mode?.action === "copy" && ["visible", "full"].includes(mode.mode)) {
      capture(mode.mode, undefined, true).then(reply);
      return true;
    }
    if (["visible", "full", "region"].includes(mode)) {
      if (busy) {
        reply(false);
        return;
      }
      // Pin the source before closing the popup or waiting for it to disappear.
      chrome.tabs.query({ active: true, currentWindow: true }).then(
        ([tab]) => {
          reply(Boolean(tab));
          if (tab) setTimeout(() => capture(mode, tab), 120);
        },
        () => reply(false),
      );
      return true;
    }
  });
}
