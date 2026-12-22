import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const stable = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function releaseVersion(tags, current, baseline) {
  const versions = entries => entries.filter(tag => stable.test(tag))
    .map(tag => tag.slice(1).split(".").map(Number))
    .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  // A rerun must use the original version even after later releases.
  const existing = versions(current)[0];
  if (existing) return existing.join(".");
  const [major, minor, patch] = versions([...tags, "v" + baseline])[0];
  if (patch >= 65535) throw Error("Chrome patch limit reached. Bump the minor version.");
  return [major, minor, patch + 1].join(".");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tags = (...args) => execFileSync("git", ["tag", ...args], { encoding: "utf8" }).split("\n");
  const { version } = JSON.parse(readFileSync("apps/extension/package.json", "utf8"));
  console.log(releaseVersion(tags(), tags("--points-at", "HEAD"), version));
}
