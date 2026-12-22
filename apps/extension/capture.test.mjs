import { test } from "node:test";
import assert from "node:assert/strict";
import { crop, strip } from "./geometry.js";
test("reverse drag clamps to the bitmap at 2x", () => {
  assert.deepEqual(crop({ x: 1.1, y: 0.75 }, { x: 0.25, y: -1 }, 1600, 1200), {
    x: 400,
    y: 0,
    w: 1200,
    h: 900,
  });
});
test("tiles cover every output row exactly once including the final overlap", () => {
  for (const scale of [1, 1.25, 1.5, 2])
    for (const total of [801, 1201, 1600, 3217]) {
      let row = 0;
      for (let covered = 0; covered < total; covered += 800) {
        const top = Math.min(covered, total - 800);
        const tile = strip(top, covered, total, 800, 800 * scale);
        assert.equal(tile.start, row);
        assert.equal(Math.round(top * scale) + tile.source, row);
        row += tile.height;
      }
      assert.equal(row, Math.round(total * scale));
    }
});
test("reject a page that refuses to scroll", () =>
  assert.throws(() => strip(0, 800, 1600, 800, 800)));
test("worker restores scroll state even on screenshot failure", async () => {
  const calls = [];
  let command;
  const tab = { id: 1, url: "https://example.org/", windowId: 1 };
  globalThis.chrome = {
    runtime: { onMessage: { addListener() {} }, getURL: (path) => path },
    commands: { onCommand: { addListener: (fn) => (command = fn) } },
    tabs: {
      query: async () => [tab],
      captureVisibleTab: async () => {
        throw Error("blocked");
      },
      create: async ({ url }) => calls.push(url),
    },
    scripting: {
      executeScript: async ({ args }) => {
        calls.push(args[0]);
        return [{ result: { total: 900, viewport: 800, width: 1024, top: 0 } }];
      },
    },
  };
  (await import("./worker.js")).registerCapture();
  await command("full");
  assert.deepEqual(calls, ["start", "reset", "popup.html?error=blocked"]);
});
test("full-page worker sends two stitched tiles to the editor", async () => {
  let command, editor, stored;
  const rows = [];
  const tab = { id: 2, windowId: 3, url: "https://example.org/" };
  globalThis.chrome = {
    runtime: { onMessage: { addListener() {} }, getURL: (path) => path },
    commands: { onCommand: { addListener: (fn) => (command = fn) } },
    tabs: {
      query: async () => [tab],
      captureVisibleTab: async () => "data:image/png;base64,AA==",
      create: async ({ url }) => (editor = url),
    },
    scripting: {
      executeScript: async ({ args }) => [
        {
          result: {
            total: 900,
            viewport: 800,
            width: 1024,
            top: args[0] === "next" ? 100 : 0,
          },
        },
      ],
    },
  };
  globalThis.createImageBitmap = async () => ({
    width: 1024,
    height: 800,
    close() {},
  });
  globalThis.OffscreenCanvas = class {
    constructor(width, height) {
      this.width = width;
      this.height = height;
    }
    getContext() {
      return {
        drawImage: (_, x, src, w, h, dx, dest) => rows.push([src, h, dest]),
      };
    }
    convertToBlob() {
      return new Blob(["sample"]);
    }
  };
  globalThis.caches = {
    open: async () => ({
      keys: async () => [],
      put: async (key, response) => {
        stored = key;
        assert.equal(await response.text(), "sample");
      },
    }),
  };
  (await import("./worker.js?success")).registerCapture();
  await command("full");
  assert.deepEqual(rows, [
    [0, 800, 0],
    [700, 100, 800],
  ]);
  const params = new URLSearchParams(editor.split("?")[1]);
  assert.equal(params.get("mode"), "full");
  assert.equal(stored, "https://capkit.invalid/capture/" + params.get("key"));
});

for (const mode of ["visible", "full", "region"]) {
  test("popup captures " + mode + " on the same web fixture", async () => {
    const tab = { id: 4, windowId: 5, url: "https://example.org/fixture" };
    let listener,
      finish,
      stored = false;
    const opened = new Promise((resolve) => (finish = resolve));
    const base = "chrome-extension://capkit/";
    globalThis.chrome = {
      runtime: {
        id: "capkit",
        getURL: (path) => base + path,
        onMessage: { addListener: (fn) => (listener = fn) },
      },
      commands: { onCommand: { addListener() {} } },
      tabs: {
        query: async (opts) => {
          assert.ok(opts.currentWindow || opts.windowId === 5);
          return [tab];
        },
        captureVisibleTab: async (id) => {
          assert.equal(id, 5);
          return "data:image/png;base64,AA==";
        },
        create: async ({ url }) => finish(new URL(url)),
      },
      scripting: {
        executeScript: async () => [
          { result: { total: 800, viewport: 800, width: 1000, top: 0 } },
        ],
      },
    };
    globalThis.caches = {
      open: async () => ({
        keys: async () => [],
        put: async () => {
          stored = true;
        },
      }),
    };
    globalThis.createImageBitmap = async () => ({
      width: 1000,
      height: 800,
      close() {},
    });
    globalThis.OffscreenCanvas = class {
      constructor(width) {
        this.width = width;
      }
      getContext() {
        return { drawImage() {} };
      }
      convertToBlob() {
        return new Blob(["sample"]);
      }
    };
    (await import("./worker.js?popup=" + mode)).registerCapture();
    const accepted = await new Promise((resolve) =>
      listener(mode, { id: "capkit" }, resolve),
    );
    assert.equal(accepted, true);
    const editor = await opened;
    assert.equal(editor.searchParams.get("mode"), mode, editor.href);
    assert.ok(stored);
  });
}
test("region command works without URL metadata and reuses the open editor", async () => {
  let command, request;
  const tab = { id: 7, windowId: 8 };
  const editors = [];
  const base = "chrome-extension://capkit/";
  globalThis.chrome = {
    runtime: {
      getURL: (path) => base + path,
      onMessage: { addListener() {} },
      sendMessage: async (msg) => {
        request = msg;
        return true;
      },
    },
    commands: { onCommand: { addListener: (fn) => (command = fn) } },
    tabs: {
      query: async () => [tab],
      captureVisibleTab: async () => "data:image/png;base64,AA==",
      create: async ({ url }) => editors.push(url),
    },
  };
  globalThis.caches = {
    open: async () => ({ keys: async () => [], put: async () => {} }),
  };
  (await import("./worker.js?editor")).registerCapture();
  await command("region", tab);
  const key = new URL(editors[0]).searchParams.get("key");
  assert.ok(key);
  await command("region", { ...tab, url: editors[0] });
  assert.deepEqual(request, { action: "crop", key });
  assert.equal(editors.length, 1);
});

test("instant capture reports restricted pages without opening a tab", async () => {
  let listener;
  const opened = [];
  globalThis.chrome = {
    runtime: {
      id: "capkit",
      getURL: path => "chrome-extension://capkit/" + path,
      onMessage: { addListener: fn => (listener = fn) },
    },
    commands: { onCommand: { addListener() {} } },
    tabs: {
      query: async () => [{ id: 1, windowId: 1, url: "chrome://settings/" }],
      create: async options => opened.push(options),
    },
  };
  (await import("./worker.js?instant")).registerCapture();
  const result = await new Promise(resolve =>
    listener({ action: "copy", mode: "visible" }, { id: "capkit" }, resolve));
  assert.match(result.error, /restricted/);
  assert.deepEqual(opened, []);
});

test("instant capture removes the PNG if the requesting popup closed", async () => {
  let listener, stored, deleted;
  globalThis.chrome = {
    runtime: {
      id: "capkit",
      getURL: path => "chrome-extension://capkit/" + path,
      onMessage: { addListener: fn => (listener = fn) },
      getContexts: async filter => {
        if (filter.contextTypes) return [{ contextId: "closed-popup" }];
        assert.deepEqual(filter.contextIds, ["closed-popup"]);
        return [];
      },
    },
    commands: { onCommand: { addListener() {} } },
    tabs: {
      query: async () => [{ id: 1, windowId: 1 }],
      captureVisibleTab: async () => "data:image/png;base64,AA==",
    },
  };
  globalThis.caches = {
    open: async () => ({
      keys: async () => [],
      put: async key => { stored = key; },
      delete: async key => { deleted = key; },
    }),
  };
  (await import("./worker.js?closed")).registerCapture();
  const result = await new Promise(resolve =>
    listener({ action: "copy", mode: "visible" },
      { id: "capkit" }, resolve));
  assert.equal(result.error, "Capture popup closed.");
  assert.equal(new URL(stored).searchParams.get("copy"), "closed-popup");
  assert.equal(deleted, stored);
});
