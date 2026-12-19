import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  lstat,
  writeFile,
} from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { launch, recording } from "./browser.mjs";
import { usage } from "./media.mjs";
const root = join(tmpdir(), "capkit-" + (process.getuid?.() ?? "user"));
async function directory(name) {
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(name))
    usage("Use a short alphanumeric session name");
  await mkdir(root, { mode: 0o700, recursive: true });
  const st = await lstat(root);
  if (
    !st.isDirectory() ||
    (process.getuid && (st.uid !== process.getuid() || st.mode & 0o077))
  )
    throw Error("Session directory must be private");
  return join(root, name);
}
async function put(path, value) {
  const temp = path + ".tmp";
  await writeFile(temp, JSON.stringify(value), { mode: 0o600 });
  await rename(temp, path);
}
async function get(path) {
  return JSON.parse(await readFile(path, "utf8"));
}
export async function request(command) {
  const name = command.opts.session || "default",
    dir = await directory(name);
  const id = randomUUID();
  if (command.action === "start") {
    try {
      await mkdir(dir, { mode: 0o700 });
    } catch (e) {
      if (e.code === "EEXIST")
        usage(
          "Session already exists. Use another name or stop the current session.",
        );
      throw e;
    }
    await put(join(dir, "start"), { ...command, id });
    const child = spawn(
      process.execPath,
      [process.argv[1], "_worker", name, id],
      { detached: true, stdio: "ignore" },
    );
    child.unref();
  } else {
    try {
      await put(join(dir, id + ".request"), command);
    } catch (e) {
      if (e.code === "ENOENT") usage("Session not running");
      throw e;
    }
  }
  const file = join(dir, id + ".reply");
  for (let i = 0; i < 900; i++) {
    const result = await get(file).catch((e) => {
      if (e.code === "ENOENT") return null;
      throw e;
    });
    if (!result) {
      await wait(50);
      continue;
    }
    await rm(file, { force: true });
    if (result.error)
      throw Object.assign(Error(result.error), {
        code: result.code || "FAILED",
      });
    return { session: name, ...result };
  }
  throw Error("Timed out waiting for the recorder");
}
export async function worker(
  name,
  id,
  openBrowser = launch,
  idleLimit = 30 * 60 * 1000,
) {
  const dir = await directory(name);
  const start = await get(join(dir, "start"));
  if (!/^[a-f0-9-]{36}$/.test(id) || start.id !== id)
    usage("Invalid session identifier");
  let browser,
    reply = join(dir, id + ".reply"),
    done = false;
  try {
    const source = await openBrowser(start.arg, start.opts);
    browser = source.browser;
    const run = recording(source.page, dir, source.viewport);
    await put(reply, await run(start));
    let idle = Date.now();
    while (!done && Date.now() - idle < idleLimit && browser.isConnected()) {
      const input = (await readdir(dir)).find((n) => n.endsWith(".request"));
      if (!input) {
        await wait(75);
        continue;
      }
      const command = await get(join(dir, input));
      await rm(join(dir, input));
      reply = join(dir, input.replace(".request", ".reply"));
      try {
        const result = await run(command);
        await put(reply, result);
        done = ["stopped", "discarded"].includes(result.state);
      } catch (e) {
        await put(reply, { error: e.message, code: e.code });
      }
      idle = Date.now();
    }
  } catch (e) {
    await put(reply, { error: e.message, code: e.code });
  } finally {
    await browser?.close().catch(() => {});
    // Allow the last client to consume its response before removing session data.
    for (let i = 0; i < 100; i++) {
      try {
        await lstat(reply);
      } catch {
        break;
      }
      await wait(50);
    }
    await rm(dir, { recursive: true, force: true });
  }
}
