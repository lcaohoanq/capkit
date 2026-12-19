// Bound memory when comparing long recordings or verifying a saved file.
export async function identical(a: Blob, b: Blob) {
  if (a.size !== b.size) return false;
  const chunk = 1024 * 1024;
  for (let i = 0; i < a.size; i += chunk) {
    const x = new Uint8Array(await a.slice(i, i + chunk).arrayBuffer());
    const y = new Uint8Array(await b.slice(i, i + chunk).arrayBuffer());
    if (!x.every((v, j) => v === y[j])) return false;
  }
  return true;
}
export async function removeRecording(id: string, expected?: Blob) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Invalid recording ID.");
  const dir = await (
    await navigator.storage.getDirectory()
  ).getDirectoryHandle("recordings");
  if (expected) {
    const current = await (await dir.getFileHandle(id + ".webm")).getFile();
    if (!(await identical(current, expected)))
      throw Error("Source changed. Keeping original.");
  }
  await dir.removeEntry(id + ".webm");
  await dir.removeEntry(id + ".json").catch(() => {});
}
export async function verifiedSave(handle: FileSystemFileHandle, blob: Blob) {
  const writer = await handle.createWritable();
  try {
    await writer.write(blob);
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
  if (!blob.size || !(await identical(await handle.getFile(), blob)))
    throw Error("Could not verify the saved video. Original retained.");
}
