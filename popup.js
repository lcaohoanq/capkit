import { $, say, press } from "./ui.js";
for (const tab of ["shot", "record"])
  $(tab).onclick = () => {
    const record = tab === "record";
    press($("shot"), !record);
    press($("record"), record);
    $("video").hidden = !record;
    $("modes").hidden = record;
  };
const modes = document.querySelectorAll("[data-mode]");
let mode = "visible";
for (const b of modes)
  b.onclick = () => {
    mode = b.dataset.mode;
    for (const other of modes) press(other, b === other);
    $("shortcut").textContent =
      "Shortcut · Alt + Shift + " + b.querySelector("kbd").textContent;
  };
$("capture").onclick = async () => {
  try {
    if (await chrome.runtime.sendMessage(mode)) window.close();
    else say("Capture in progress. Please wait.");
  } catch {
    say("Reload the extension and try again.");
  }
};
$("recorder").onclick = async () => {
  const url = chrome.runtime.getURL("recorder.html");
  const [existing] = await chrome.runtime.getContexts({ documentUrls: [url] });
  if (existing) {
    await chrome.tabs.update(existing.tabId, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else await chrome.tabs.create({ url });
  window.close();
};
$("editor").onclick = () =>
  chrome.tabs.create({ url: chrome.runtime.getURL("editor.html") });
