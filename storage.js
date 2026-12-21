import { validate } from "./timeline.js";
function database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("capkit-editor", 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("projects");
      req.result.createObjectStore("media");
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
export async function store(id, project, source) {
  const db = await database();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(["projects", "media"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      const records = tx.objectStore("projects"),
        media = tx.objectStore("media");
      if (project && source) {
        records.put(
          {
            id,
            project: validate(project),
            updated: Date.now(),
            bytes: source.size,
          },
          id,
        );
        media.put(source, id);
      } else {
        records.delete(id);
        media.delete(id);
      }
    });
  } finally {
    db.close();
  }
}
async function read(name, key) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const items = db.transaction(name).objectStore(name);
      const request = key ? items.get(key) : items.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
export const library = async () =>
  (await read("projects")).sort((a, b) => b.updated - a.updated);
export const loadMedia = (id) => read("media", id);
