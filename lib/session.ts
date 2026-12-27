import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { readDb, withLock } from "./store";
import { AppError, type Side } from "./types";

// Each browser gets a random cookie. The deal keys stay on the server, filed under that cookie.
const COOKIE = "proviso_session";

export async function currentSession() {
  const id = (await cookies()).get(COOKIE)?.value ?? "";
  const { sessions } = await readDb();
  return id && Object.hasOwn(sessions, id) ? { id, ...sessions[id] } : null;
}

export async function saveKeys(dealId: string, keys: Partial<Record<Side, string>>) {
  let id = (await currentSession())?.id;
  if (!id) {
    id = randomBytes(24).toString("hex");
    (await cookies()).set(COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: (await headers()).get("x-forwarded-proto")?.startsWith("https") ?? false,
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });
  }
  await withLock((db) => {
    const s = (db.sessions[id] ??= { createdAt: new Date().toISOString(), keys: {} });
    s.keys[dealId] = { ...s.keys[dealId], ...keys };
  });
}

/** Which sides of this deal this browser holds keys for. */
export async function keysFor(dealId: string) {
  const s = await currentSession();
  const keys = s && Object.hasOwn(s.keys, dealId) ? s.keys[dealId] : null;
  if (!keys) throw new AppError("We couldn't find that deal in this browser.", 404);
  return keys;
}
