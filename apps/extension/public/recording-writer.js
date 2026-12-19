// Dedicated worker. Serialize writes so the final acknowledgement includes every chunk.
let file,
  directory,
  offset = 0,
  queue = Promise.resolve(),
  failed = false;
async function write(message) {
  const { id, blob, session, finish } = message;
  if (!directory) {
    directory = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle("recordings", { create: true });
    const handle = await directory.getFileHandle(id + ".webm", {
      create: true,
    });
    file = await handle.createSyncAccessHandle();
  }
  if (blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const written = file.write(bytes, { at: offset });
    if (written !== bytes.length) {
      file.truncate(offset);
      throw Error("Storage full. The last chunk was discarded.");
    }
    offset += written;
    file.flush();
  }
  if (finish) file.close();
  if (session) {
    const metadata = await directory.getFileHandle(id + ".json", {
      create: true,
    });
    const draft = await metadata.createWritable();
    await draft.write(
      JSON.stringify({ ...session, bytes: offset, complete: !!finish }),
    );
    await draft.close();
  }
  self.postMessage({ bytes: offset, finish, ack: blob?.size || 0 });
}
self.onmessage = ({ data }) => {
  queue = queue
    .then(() => (failed ? undefined : write(data)))
    .catch((error) => {
      failed = true;
      try {
        file?.close();
      } catch {}
      self.postMessage({ error: error.message });
    });
};
