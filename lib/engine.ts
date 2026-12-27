import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { aiMode, judge, readChat, type ReadResult } from "./ai";
import { LIMITS, isSampleChat } from "./config";
import { openLink, readImage } from "./evidence";
import { isLate, payablePaise } from "./money";
import { deletePhoto, readDb, readPhoto, savePhoto, withLock } from "./store";
import * as stripe from "./stripe";
import { AppError, type Db, type Deal, type DealSummary, type DealView, type Part, type Person, type Side, type SideKeys, type Verdict } from "./types";

// The only file that changes a deal.

const secret = () => randomBytes(24).toString("hex");
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function findDeal(db: Db, id: string): Deal {
  if (!Object.hasOwn(db.deals, id)) throw new AppError("We couldn't find that deal.", 404);
  return db.deals[id];
}

function requireKey(deal: Deal, side: Side, key: string) {
  const want = Buffer.from(side === "payer" ? deal.payerKey : deal.workerKey);
  const got = Buffer.from(String(key ?? ""));
  if (want.length !== got.length || !timingSafeEqual(want, got))
    throw new AppError(side === "payer" ? `Only ${deal.payer} (who pays) can do that.` : `Only ${deal.worker} (who does the work) can do that.`, 403);
}

function findPart(deal: Deal, id: string): Part {
  const part = deal.parts.find((p) => p.id === id);
  if (!part) throw new AppError("We couldn't find that part of the deal.", 404);
  return part;
}

function checkDeadline(dueAt: string) {
  if (!dueAt) return;
  if (Date.parse(dueAt) <= Date.now()) throw new AppError("A deadline in this deal has already passed. Please agree a new one.");
  if (Date.parse(dueAt) > Date.now() + LIMITS.maxDeadlineDays * 86_400_000)
    throw new AppError(`Deadlines must be within ${LIMITS.maxDeadlineDays} days, because a card can only hold money for about a week.`);
}

/** Checks everything the AI returned and turns rupees into integer paise, once. */
function toParts(chat: string, read: ReadResult): Part[] {
  if (read.problem) throw new AppError(read.problem, 422);
  if (!Array.isArray(read.parts) || !read.parts.length) throw new AppError("We couldn't find a clear amount and task.", 422);
  if (read.parts.length > LIMITS.maxParts) throw new AppError(`This deal has more than ${LIMITS.maxParts} parts. Please split it up.`, 422);
  const flatChat = squash(chat);
  return read.parts.map((p) => {
    const amountPaise = Math.round(Number(p.amount_rupees) * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise < LIMITS.minPartPaise || amountPaise > LIMITS.maxPartPaise)
      throw new AppError("Each part must be between ₹50 and ₹5,00,000.", 422);
    if (!p.requirement?.trim()) throw new AppError("It isn't clear what work is needed.", 422);
    const latePercent = Number(p.late_percent) || 0;
    if (latePercent < 0 || latePercent > 100) throw new AppError("The late cut must be between 0% and 100%.", 422);
    const dueAt = p.due_at?.trim() ?? "";
    if (dueAt && (!/T.*\+05:30$/.test(dueAt) || Number.isNaN(Date.parse(dueAt)))) throw new AppError("The deadline isn't clear.", 422);
    checkDeadline(dueAt);
    const quote = String(p.quote ?? "").trim();
    return {
      id: randomUUID().slice(0, 8),
      title: p.title?.trim() || "Work",
      requirement: p.requirement.trim(),
      quote,
      quoteFound: !!quote && flatChat.includes(squash(quote)),
      amountPaise,
      dueAt,
      latePercent,
      status: "DRAFT",
    };
  });
}

const other = (side: Side): Side => (side === "payer" ? "worker" : "payer");
export const bothAgreed = (deal: Deal) => deal.sample || !!(deal.people?.payer && deal.people.worker);

/** One person takes a side, and an invite opens for the other one. */
function takeSide(deal: Deal, side: Side, person: Person) {
  deal.people = { ...deal.people, [side]: person };
  deal[side] = person.name;
  if (!deal.people[other(side)]) deal.invite = { token: secret(), side: other(side) };
}

/** Works out which side someone is on from the names in the chat, if exactly one matches. */
function guessSide(read: ReadResult, name: string): Side | null {
  const first = (s: string) => squash(s ?? "").toLowerCase().split(" ")[0];
  const payer = first(read.payer) === first(name);
  const worker = first(read.worker) === first(name);
  return payer === worker ? null : payer ? "payer" : "worker";
}

/** Returns the keys the creator should keep: both for the sample deal, or until they say which side they are on. */
export async function createDeal(chatInput: unknown, person: Person | null, spoken = false): Promise<{ id: string; keys: SideKeys }> {
  const chat = typeof chatInput === "string" ? chatInput.trim() : "";
  if (!chat) throw new AppError("Please paste a chat first.");
  if (chat.length > LIMITS.chatChars) throw new AppError("That chat is too long. Please paste only the part about the deal.");
  const sample = !spoken && isSampleChat(chat);
  if (!sample && !person) throw new AppError("Please sign in to make your own deal. The sample chat works without signing in.", 401);
  const mode = aiMode();
  const read = await readChat(chat, spoken ? person?.name : undefined);
  const parts = toParts(chat, read);
  const deal: Deal = {
    id: randomBytes(8).toString("hex"),
    createdAt: new Date().toISOString(),
    chat,
    title: read.title?.trim() || "Deal",
    payer: read.payer?.trim() || "Payer",
    worker: read.worker?.trim() || "Worker",
    payerKey: secret(),
    workerKey: secret(),
    sample,
    spoken: spoken || undefined,
    aiMode: mode,
    fundAttempt: 0,
    strayHolds: [],
    parts,
  };
  const side = !sample && person ? guessSide(read, person.name) : null;
  if (side) takeSide(deal, side, person!);
  await withLock((db) => {
    db.deals[deal.id] = deal;
  });
  const keys: SideKeys = { payer: deal.payerKey, worker: deal.workerKey };
  if (side) delete keys[other(side)];
  return { id: deal.id, keys };
}

/** The creator says which side they are on. They keep only that side's key. */
export function chooseSide(id: string, key: string, side: Side, person: Person): Promise<SideKeys> {
  return withLock((db) => {
    const deal = findDeal(db, id);
    requireKey(deal, side, key);
    if (deal.sample || deal.people?.payer || deal.people?.worker) throw new AppError("The sides in this deal are already chosen.", 409);
    takeSide(deal, side, person);
    return { [side]: key };
  });
}

function findInvite(db: Db, token: string) {
  const deal = Object.values(db.deals).find((d) => token && d.invite?.token === token);
  if (!deal) throw new AppError("This invite has already been used, or the link is wrong.", 404);
  return { deal, side: deal.invite!.side };
}

/** What someone sees before joining: the terms, not the chat or contact details. */
export async function viewInvite(token: string) {
  const { deal, side } = findInvite(await readDb(), token);
  const { title, payer, worker, parts } = deal;
  return { title, payer, worker, side, from: deal.people![other(side)]!.name, parts };
}

/** The other person agrees and joins. The invite then stops working. */
export function joinDeal(token: string, person: Person): Promise<{ id: string; keys: SideKeys }> {
  return withLock((db) => {
    const { deal, side } = findInvite(db, token);
    if (deal.people?.[other(side)]?.accountId === person.accountId)
      throw new AppError("This invite is for the other person. Please send them the link.", 409);
    takeSide(deal, side, person);
    deal.invite = undefined;
    return { id: deal.id, keys: { [side]: side === "payer" ? deal.payerKey : deal.workerKey } };
  });
}

/** In plain words: what has to happen next, and whether it is this person's turn. */
export function nextStep(deal: Deal, side: Side | null): { next: string; onYou: boolean } {
  const turn = (who: Side, what: string) =>
    side === who ? { next: `Your turn: ${what}`, onYou: true } : { next: `Waiting for ${deal[who]} to ${what}`, onYou: false };
  const has = (s: Part["status"]) => deal.parts.some((p) => p.status === s);
  if (!deal.sample && !deal.people?.payer && !deal.people?.worker) return { next: "Your turn: say which side you are on", onYou: true };
  if (!bothAgreed(deal)) return { next: `Waiting for ${deal[deal.invite!.side]} to join`, onYou: false };
  if (has("DRAFT")) return turn("payer", "agree and hold the money");
  if (has("ASK")) return turn("payer", "decide on a part");
  if (has("CHECKING")) return { next: "Checking the work now", onYou: false };
  if (has("HELD")) return turn("worker", "submit the work");
  return { next: "Finished", onYou: false };
}

export async function listDeals(mine: Record<string, SideKeys>): Promise<DealSummary[]> {
  const { deals } = await readDb();
  return Object.keys(mine)
    .flatMap((id) => (Object.hasOwn(deals, id) ? [deals[id]] : []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((d) => {
      const sides = Object.keys(mine[d.id]) as Side[];
      const totalPaise = d.parts.reduce((n, p) => n + p.amountPaise, 0);
      return { id: d.id, title: d.title, payer: d.payer, worker: d.worker, totalPaise, ...nextStep(d, sides.length === 1 ? sides[0] : null) };
    });
}

export async function viewDeal(id: string, sides: Side[], origin: string): Promise<DealView> {
  const deal = findDeal(await readDb(), id);
  const { payerKey: _p, workerKey: _w, fundAttempt: _f, strayHolds: _s, people, invite, ...rest } = deal;
  const them = sides.length === 1 ? people?.[other(sides[0])] : undefined;
  return {
    ...rest,
    sides,
    bothAgreed: bothAgreed(deal),
    invite: invite && { url: `${origin}/join/${invite.token}`, side: invite.side },
    contact: them && { name: them.name, phone: them.phone },
  };
}

/** The payer agrees: one hold per part, all or nothing. */
export function fundDeal(id: string, key: string) {
  return withLock(async (db) => {
    const deal = findDeal(db, id);
    requireKey(deal, "payer", key);
    if (!bothAgreed(deal)) throw new AppError("Both people need to agree before any money is held.", 409);
    if (deal.parts.some((p) => p.status !== "DRAFT")) throw new AppError("The money for this deal is already held.", 409);
    deal.parts.forEach((p) => checkDeadline(p.dueAt));

    // The attempt number changes only after a failure, so repeating a request that crashed reuses the same holds.
    const results = await Promise.allSettled(
      deal.parts.map((p) => stripe.hold(p.amountPaise, `Proviso: ${p.title}`.slice(0, 200), `hold:${deal.id}:${p.id}:${deal.fundAttempt}`)),
    );
    const failed = results.find((r) => r.status === "rejected");
    if (failed) {
      deal.fundAttempt++;
      const made = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      await cancelAll(deal, made);
      const why = failed.reason instanceof AppError ? failed.reason.message : "Something went wrong.";
      throw new AppError(
        `${why} No money is held${deal.strayHolds.length ? ", except a hold we couldn't cancel. It will end by itself within 7 days" : ""}.`,
        402,
      );
    }
    await cancelAll(deal, []);
    deal.payMode = stripe.paymentMode();
    deal.parts.forEach((p, i) => {
      p.holdId = (results[i] as PromiseFulfilledResult<string>).value;
      p.status = "HELD";
    });
  });
}

async function cancelAll(deal: Deal, holds: string[]) {
  const all = [...deal.strayHolds, ...holds];
  const done = await Promise.allSettled(all.map((h) => stripe.cancel(h)));
  deal.strayHolds = all.filter((_, i) => done[i].status === "rejected");
}

/** The worker hands in a link or a photo. The AI runs outside the lock; money moves inside it. */
export async function submitWork(id: string, key: string, partId: string, work: { link?: unknown; photo?: unknown; note?: unknown }) {
  const photo = work.photo ? readImage(work.photo) : null;
  const link = !photo && typeof work.link === "string" ? work.link.trim() : "";
  const note = typeof work.note === "string" ? work.note.trim().slice(0, LIMITS.noteChars) : "";
  if (!photo && (!link || link.length > 2000)) throw new AppError("Please add a link or a photo of the finished work.");

  const submissionId = randomUUID();
  let oldPhoto = "";
  const requirement = await withLock((db) => {
    const deal = findDeal(db, id);
    requireKey(deal, "worker", key);
    const part = findPart(deal, partId);
    if (part.status !== "HELD") throw new AppError(whyNotSubmittable(deal, part), 409);
    part.status = "CHECKING";
    if (part.submission?.photo) oldPhoto = part.submission.id;
    part.submission = {
      id: submissionId,
      link,
      photo: photo?.mimeType,
      note,
      at: new Date().toISOString(),
      step: photo ? "Opening the photo" : "Opening the link",
    };
    part.verdict = part.message = undefined;
    return part.requirement;
  });

  const stillMine = (part: Part) => part.status === "CHECKING" && part.submission?.id === submissionId;
  const update = (fn: (deal: Deal, part: Part) => Promise<void> | void) =>
    withLock(async (db) => {
      const deal = findDeal(db, id);
      const part = findPart(deal, partId);
      if (stillMine(part)) await fn(deal, part);
    });

  let verdict: Verdict;
  try {
    if (photo) await savePhoto(submissionId, photo.bytes);
    if (oldPhoto) await deletePhoto(oldPhoto);
    const proof = photo ?? (await openLink(link));
    await update((_, part) => {
      part.submission!.step = "Comparing it with the deal";
    });
    verdict = await judge(requirement, proof, note);
  } catch (e) {
    if (!(e instanceof AppError)) console.error("Check failed:", e);
    const message = e instanceof AppError ? e.message : "The check didn't finish. Please try again.";
    await update((_, part) => {
      part.status = "HELD";
      part.message = message;
    });
    throw new AppError(message, e instanceof AppError ? e.status : 500);
  }

  await update(async (_, part) => {
    part.verdict = verdict;
    if (verdict.verdict === "met") await pay(part, "HELD");
    else part.status = verdict.verdict === "unsure" ? "ASK" : "HELD";
  });
}

function whyNotSubmittable(deal: Deal, part: Part) {
  switch (part.status) {
    case "DRAFT":
      return `${deal.payer} hasn't agreed and held the money yet.`;
    case "CHECKING":
      return "This part is already being checked.";
    case "ASK":
      return `${deal.payer} is deciding on this part.`;
    case "PAID":
      return "This part is already paid.";
    default:
      return "This part is closed.";
  }
}

/** Call only inside the lock, after checking the status. */
async function pay(part: Part, ifItFails: "HELD" | "ASK") {
  const at = part.submission!.at;
  const amount = payablePaise(part, at);
  part.late = isLate(part.dueAt, at);
  try {
    if (amount <= 0) {
      await stripe.cancel(part.holdId!);
      part.status = "RELEASED";
      part.message = "The late cut left nothing to pay, so the money went back.";
      return;
    }
    const taken = await stripe.capture(part.holdId!, amount);
    if (taken === "gone") {
      part.status = "RELEASED";
      part.message = "The hold on the card had already ended, so nothing was paid.";
      return;
    }
    part.status = "PAID";
    part.paidPaise = taken;
    part.message = undefined;
  } catch (e) {
    // Trying again is safe: Stripe pays a hold only once.
    part.status = ifItFails;
    part.message = `The work passed, but the payment didn't go through. ${e instanceof AppError ? e.message : "Please try again."}`;
  }
}

/** The AI was unsure, so the payer decides. */
export function decide(id: string, key: string, partId: string, decision: unknown) {
  return withLock(async (db) => {
    const deal = findDeal(db, id);
    requireKey(deal, "payer", key);
    const part = findPart(deal, partId);
    if (part.status !== "ASK") throw new AppError("There is nothing to decide on this part right now.", 409);
    if (decision === "pay") await pay(part, "ASK");
    else if (decision === "hold") {
      part.status = "HELD";
      part.message = `${deal.payer} looked at it and wants more before paying.`;
    } else throw new AppError("Please choose to pay or to keep holding.");
  });
}

/** The photo for a part, for the two people in the deal. */
export async function viewPhoto(id: string, submissionId: string) {
  const deal = findDeal(await readDb(), id);
  const sent = deal.parts.find((p) => p.submission?.id === submissionId)?.submission;
  if (!sent?.photo) throw new AppError("We couldn't find that photo.", 404);
  return { mimeType: sent.photo, bytes: await readPhoto(submissionId) };
}

/** Demo only: moves the deadline into the past so the late cut can be shown. */
export function makeLate(id: string, key: string) {
  return withLock((db) => {
    const deal = findDeal(db, id);
    requireKey(deal, "payer", key);
    if (!deal.sample) throw new AppError("This only works on the sample deal.", 403);
    const parts = deal.parts.filter((p) => p.status === "HELD" && p.dueAt && !isLate(p.dueAt, new Date().toISOString()));
    if (!parts.length) throw new AppError("There is no held part with a deadline to make late.", 409);
    for (const p of parts) p.dueAt = new Date(Date.now() - 3_600_000).toISOString();
  });
}
