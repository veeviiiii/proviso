import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Db } from "./types";

// Next can load a module once per route, so shared state lives on globalThis.
type Shared = { db?: Db; loading?: Promise<Db>; queue: Promise<unknown> };
const shared = ((globalThis as { __provisoStore?: Shared }).__provisoStore ??= { queue: Promise.resolve() });

export const dataDir = () => process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
const file = () => path.join(dataDir(), "db.json");

async function load(): Promise<Db> {
  await mkdir(dataDir(), { recursive: true });
  let db: Db = { deals: {}, sessions: {}, accounts: {} };
  try {
    db = { ...db, ...JSON.parse(await readFile(file(), "utf8")) };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; // never overwrite a file we could not read
  }
  // A check that was running when the server stopped can never finish.
  for (const deal of Object.values(db.deals))
    for (const part of deal.parts)
      if (part.status === "CHECKING") {
        part.status = "HELD";
        part.message = "The check was interrupted. Please submit again.";
      }
  return db;
}

export async function readDb(): Promise<Db> {
  if (shared.db) return shared.db;
  shared.loading ??= load().then(
    (db) => (shared.db = db),
    (e) => {
      shared.loading = undefined;
      throw e;
    },
  );
  return shared.loading;
}

const photoFile = (id: string) => {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Bad photo id");
  return path.join(dataDir(), "photos", id);
};
export async function savePhoto(id: string, bytes: Buffer) {
  await mkdir(path.join(dataDir(), "photos"), { recursive: true });
  await writeFile(photoFile(id), bytes);
}
export const readPhoto = (id: string) => readFile(photoFile(id));
export const deletePhoto = (id: string) => rm(photoFile(id), { force: true });

async function save(db: Db) {
  const tmp = file() + ".tmp";
  await writeFile(tmp, JSON.stringify(db));
  for (let i = 0; ; i++) {
    try {
      return await rename(tmp, file());
    } catch (e) {
      if (i >= 5) throw e; // Windows virus scanners can hold the file for a moment
      await new Promise((r) => setTimeout(r, 40 * (i + 1)));
    }
  }
}

/** Runs one change at a time. Saves even when `fn` throws, so partial progress with Stripe is never lost. */
export function withLock<T>(fn: (db: Db) => Promise<T> | T): Promise<T> {
  const run = shared.queue.then(async () => {
    const db = await readDb();
    try {
      return await fn(db);
    } finally {
      await save(db);
    }
  });
  shared.queue = run.catch(() => {});
  return run;
}
