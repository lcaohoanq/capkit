#!/usr/bin/env bash
set -euo pipefail

version=${1:?Supply the release version}
output="$PWD/dist/release"
mkdir -p "$output"
archive="CapKit-$version.zip"
# Build a fresh ZIP so deleted files cannot carry over from an earlier run.
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
(cd apps/extension/.output/chrome-mv3 && zip -qr "$temp/$archive" .)
unzip -tq "$temp/$archive"
unzip -p "$temp/$archive" manifest.json | node -e '
  const manifest = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  if (manifest.version !== process.argv[1] || manifest.manifest_version !== 3)
    throw Error("Unexpected extension manifest or version");
' "$version"
mv "$temp/$archive" "$output/"
test -s CapKit-Editor.html
cp CapKit-Editor.html "$output/"
cd "$output"
sha256sum "$archive" CapKit-Editor.html > SHA256SUMS.txt
sha256sum -c SHA256SUMS.txt
