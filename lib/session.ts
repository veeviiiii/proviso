import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import dgram from "node:dgram";
import { cookies, headers } from "next/headers";
import { promisify } from "node:util";
import { readDb, withLock } from "./store";
import { AppError, type Account, type Db, type Person, type SideKeys } from "./types";

// Each browser gets a random cookie. The deal keys stay on the server, filed under the account,
// or under the cookie itself for someone trying the sample deal without signing in.
const COOKIE = "proviso_session";
const MAX_TRIES = 5;
const LOCK_MINUTES = 5;

const hashPin = async (pin: string, salt: string) => ((await promisify(scrypt)(pin, salt, 32)) as Buffer).toString("hex");
const isHttps = async () => (await headers()).get("x-forwarded-proto")?.startsWith("https") ?? false;

export const sessionId = async () => (await cookies()).get(COOKIE)?.value ?? "";
const findSession = (db: Db, id: string) => (id && Object.hasOwn(db.sessions, id) ? db.sessions[id] : null);
const findAccount = (db: Db, id: string): Account | null => db.accounts[findSession(db, id)?.accountId ?? ""] ?? null;
const keyRing = (db: Db, id: string) => (findAccount(db, id) ?? findSession(db, id))?.keys ?? {};

async function setCookie(id: string) {
  (await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure: await isHttps(), maxAge: 60 * 60 * 24 * 30, path: "/" });
}

export async function currentPerson(): Promise<Person | null> {
  const account = findAccount(await readDb(), await sessionId());
  return account && { accountId: account.id, name: account.name, phone: account.phone };
}

export async function requirePerson(): Promise<Person> {
  const person = await currentPerson();
  if (!person) throw new AppError("Please sign in first.", 401);
  return person;
}

export const allKeys = async () => keyRing(await readDb(), await sessionId());

/** The keys this browser holds for one deal. */
export async function keysFor(dealId: string): Promise<SideKeys> {
  const ring = await allKeys();
  if (!Object.hasOwn(ring, dealId)) throw new AppError("We couldn't find that deal in your deals. You may need to sign in.", 404);
  return ring[dealId];
}

export async function saveKeys(dealId: string, keys: SideKeys) {
  let id = await sessionId();
  if (!findSession(await readDb(), id)) {
    id = randomBytes(24).toString("hex");
    await setCookie(id);
  }
  await withLock((db) => {
    const session = (db.sessions[id] ??= { createdAt: new Date().toISOString(), keys: {} });
    (findAccount(db, id) ?? session).keys[dealId] = keys;
  });
}

export function readPhone(input: unknown) {
  const phone = String(input ?? "").replace(/\D/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new AppError("Please enter a 10-digit Indian mobile number.");
  return phone;
}
function readPin(input: unknown) {
  if (!/^\d{6}$/.test(String(input ?? ""))) throw new AppError("The PIN must be 6 digits.");
  return String(input);
}

/** Starts a fresh session for the account and brings along deals made in this browser before signing in. */
async function enter(accountId: string) {
  const old = await sessionId();
  const id = randomBytes(24).toString("hex");
  await withLock((db) => {
    const before = findSession(db, old);
    if (before && !before.accountId) Object.assign(db.accounts[accountId].keys, before.keys);
    if (before) delete db.sessions[old];
    db.sessions[id] = { createdAt: new Date().toISOString(), keys: {}, accountId };
  });
  await setCookie(id);
}

export async function register(nameInput: unknown, phoneInput: unknown, pinInput: unknown) {
  const name = String(nameInput ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 60) throw new AppError("Please enter your name.");
  if (!/^[\p{L}\p{M} .'-]+$/u.test(name)) throw new AppError("Please use only letters in your name.");
  const phone = readPhone(phoneInput);
  const salt = randomBytes(16).toString("hex");
  const pinHash = await hashPin(readPin(pinInput), salt);
  const id = randomUUID();
  await withLock((db) => {
    if (Object.values(db.accounts).some((a) => a.phone === phone)) throw new AppError("This number is already registered. Please sign in instead.", 409);
    db.accounts[id] = { id, createdAt: new Date().toISOString(), name, phone, salt, pinHash, wrongTries: 0, lockedUntil: 0, keys: {} };
  });
  await enter(id);
}

export async function signIn(phoneInput: unknown, pinInput: unknown) {
  const phone = readPhone(phoneInput);
  const pin = readPin(pinInput);
  const wrong = new AppError("That number and PIN don't match.", 401);
  // Count the try before checking it, so many guesses sent at once can't slip past the limit.
  const account = await withLock((db) => {
    const a = Object.values(db.accounts).find((x) => x.phone === phone);
    if (!a) throw wrong;
    if (a.lockedUntil > Date.now()) throw new AppError(`Too many wrong tries. Please wait ${LOCK_MINUTES} minutes.`, 429);
    if (++a.wrongTries >= MAX_TRIES) {
      a.lockedUntil = Date.now() + LOCK_MINUTES * 60_000;
      a.wrongTries = 0;
    }
    return { ...a };
  });
  if (!timingSafeEqual(Buffer.from(await hashPin(pin, account.salt)), Buffer.from(account.pinHash))) throw wrong;
  await withLock((db) => {
    Object.assign(db.accounts[account.id], { wrongTries: 0, lockedUntil: 0 });
  });
  await enter(account.id);
}

export async function signOut() {
  const id = await sessionId();
  await withLock((db) => {
    delete db.sessions[id];
  });
  (await cookies()).delete(COOKIE);
}

/** The laptop's own address on the network. No data is sent; this only asks which address would be used. */
const networkAddress = () =>
  new Promise<string | null>((resolve) => {
    const socket = dgram.createSocket("udp4");
    const done = (address: string | null) => {
      socket.close();
      resolve(address);
    };
    socket.on("error", () => done(null));
    socket.connect(53, "8.8.8.8", () => done(socket.address().address));
  });

/** The address this browser is using right now, so it comes back from Stripe still signed in. */
export async function ownOrigin() {
  const h = await headers();
  return `${(await isHttps()) ? "https" : "http"}://${h.get("x-forwarded-host")?.split(",")[0].trim() || h.get("host") || "localhost"}`;
}

/** The address other phones should open. "localhost" only works on this computer, so it is swapped for the network address. */
export async function publicOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host")?.split(",")[0].trim() || h.get("host") || "localhost";
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.exec(host);
  const address = local && (await networkAddress());
  return `${(await isHttps()) ? "https" : "http"}://${address ? address + (local[2] ?? "") : host}`;
}
