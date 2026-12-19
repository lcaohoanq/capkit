export type Note = {
  kind: "Marker" | "Split" | "Exclude";
  at: number;
  from?: number;
};
export type Draft = {
  id: string;
  started: number;
  elapsed: number;
  notes: Note[];
  complete?: boolean;
  bytes?: number;
};
export class Session {
  private since: number | null = null;
  private elapsed = 0;
  notes: Note[] = [];
  readonly id: string;
  readonly started: number;
  constructor(id: string, started = Date.now()) {
    this.id = id;
    this.started = started;
  }
  resume(now: number) {
    this.since ??= now;
  }
  time(now: number) {
    return (
      this.elapsed + (this.since === null ? 0 : Math.max(0, now - this.since))
    );
  }
  pause(now: number) {
    this.elapsed = this.time(now);
    this.since = null;
  }
  add(kind: Note["kind"], now: number) {
    const at = this.time(now);
    this.notes.push(
      kind === "Exclude"
        ? { kind, at, from: Math.max(0, at - 10000) }
        : { kind, at },
    );
  }
  snapshot(now: number): Draft {
    return {
      id: this.id,
      started: this.started,
      elapsed: this.time(now),
      notes: [...this.notes],
    };
  }
}
export function clock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export async function recordings() {
  return (await navigator.storage.getDirectory()).getDirectoryHandle(
    "recordings",
    { create: true },
  );
}
export async function listDrafts() {
  const dir = await recordings();
  const result: Draft[] = [];
  for await (const name of (
    dir as FileSystemDirectoryHandle & { keys(): AsyncIterable<string> }
  ).keys()) {
    if (!name.endsWith(".webm")) continue;
    const id = name.slice(0, -5);
    const file = await (await dir.getFileHandle(name)).getFile();
    let draft: Draft = {
      id,
      started: file.lastModified,
      elapsed: 0,
      notes: [],
    };
    try {
      const meta = await (await dir.getFileHandle(id + ".json")).getFile();
      draft = JSON.parse(await meta.text());
    } catch {
      /* An interrupted first checkpoint may leave only the media file. */
    }
    result.push({ ...draft, id, bytes: file.size });
  }
  return result.sort((a, b) => b.started - a.started);
}
