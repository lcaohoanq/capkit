import { spawnSync } from "node:child_process";
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { join, parse } from "node:path";
import { fileURLToPath } from "node:url";

const originals = fileURLToPath(new URL("./wallpapers/", import.meta.url));
const previews = fileURLToPath(
  new URL("./wallpaper-thumbnails/", import.meta.url),
);
await mkdir(previews, { recursive: true });
const existing = new Set(await readdir(previews));
const files = (await readdir(originals)).filter((name) =>
  /\.(jpg|jpeg|png|webp|svg)$/.test(name),
);
const names = new Set();
for (const file of files) {
  const key = parse(file).name;
  if (names.has(key)) throw Error("Duplicate wallpaper name: " + key);
  names.add(key);
}

let generated = 0;
for (const file of files) {
  const name = parse(file).name + ".webp";
  if (existing.has(name)) continue;
  const temporary = join(previews, "." + process.pid + "-" + name);
  try {
    const result = spawnSync(
      "magick",
      [
        join(originals, file),
        "-auto-orient",
        "-thumbnail",
        "96x72^",
        "-gravity",
        "center",
        "-extent",
        "96x72",
        "-strip",
        "-quality",
        "82",
        temporary,
      ],
      { stdio: "inherit" },
    );
    if (result.error?.code === "ENOENT")
      throw Error("Install ImageMagick 7 to generate thumbnails.");
    if (result.error) throw result.error;
    if (result.status !== 0)
      throw Error("Could not generate preview for " + file);
    await rename(temporary, join(previews, name));
    generated++;
  } finally {
    await rm(temporary, { force: true });
  }
}
console.log(
  `Generated ${generated} missing thumbnails for ${files.length} wallpapers.`,
);
