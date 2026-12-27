import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { aiMode, judge, readChat, type ReadResult } from "./ai";
import { LIMITS, isSampleChat } from "./config";
import { openLink, readImage } from "./evidence";
import { isLate, payablePaise } from "./money";
import { nextStep } from "./steps";
import { deletePhoto, readDb, readPhoto, savePhoto, withLock } from "./store";
import * as stripe from "./stripe";
import { AppError, type Db, type Contact, type Deal, type DealSummary, type Incoming, type DealView, type Part, type Person, type Side, type SideKeys, type Verdict } from "./types";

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
const totalOf = (deal: Deal) => deal.parts.reduce((n, p) => n + p.amountPaise, 0);
const sideChosen = (deal: Deal) => deal.sample || !!(deal.people?.payer || deal.people?.worker);
export const bothAgreed = (deal: Deal) => deal.sample || !!(deal.people?.payer && deal.people.worker);

/** One person takes a side, and an invite opens for the other one. */
function takeSide(deal: Deal, side: Side, person: Person) {
  deal.people = { ...deal.people, [side]: person };
  deal[side] = person.name;
  if (!deal.people[other(side)]) deal.invite = { token: secret(), side: other(side), phone: deal.invitePhone };
  deal.invitePhone = undefined;
}

/** Works out which side someone is on from the names in the chat, if exactly one matches. */
function guessSide(read: ReadResult, name: string): Side | null {
  const first = (s: string) => squash(s ?? "").toLowerCase().split(" ")[0];
  const payer = first(read.payer) === first(name);
  const worker = first(read.worker) === first(name);
  return payer === worker ? null : payer ? "payer" : "worker";
}

export type NewDeal = { chat: unknown; spoken?: boolean; phone?: string; known?: string[] };

/** Reads the chat or instruction and works out the whole deal, but saves nothing yet. */
export async function prepareDeal(input: NewDeal, person: Person | null): Promise<Deal> {
  const chat = typeof input.chat === "string" ? input.chat.trim() : "";
  if (!chat) throw new AppError("Please say, paste or upload the deal first.");
  if (chat.length > LIMITS.chatChars) throw new AppError("That chat is too long. Please paste only the part about the deal.");
  const sample = !input.spoken && isSampleChat(chat);
  if (!sample && !person) throw new AppError("Please sign in to make your own deal.", 401);
  if (input.phone && input.phone === person?.phone) throw new AppError("That is your own number. Please enter the other person's.");
  const mode = aiMode();
  const read = await readChat(chat, input.spoken ? person?.name : undefined, input.known);
  // Said without an amount: ask for it, the way a person would.
  if (input.spoken && read.parts?.some((p) => !Number(p.amount_rupees))) throw new AppError("How much is it for?", 422);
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
    spoken: input.spoken || undefined,
    aiMode: mode,
    fundAttempt: 0,
    strayHolds: [],
    parts,
    invitePhone: sample ? undefined : input.phone,
  };
  const side = !sample && person ? guessSide(read, person.name) : null;
  if (side) takeSide(deal, side, person!);
  return deal;
}

/** Saves a prepared deal. Returns the keys the creator keeps: both for the sample deal, or until they say which side they are on. */
export async function saveDeal(deal: Deal): Promise<{ id: string; keys: SideKeys }> {
  deal.parts.forEach((p) => checkDeadline(p.dueAt));
  await withLock((db) => {
    db.deals[deal.id] = deal;
  });
  const keys: SideKeys = { payer: deal.payerKey, worker: deal.workerKey };
  if (deal.invite) delete keys[deal.invite.side];
  return { id: deal.id, keys };
}

/** Sends the open invite to one mobile number. From then on only that number can answer it. */
export function sendInvite(id: string, keys: SideKeys, phone: string, person: Person) {
  return withLock((db) => {
    const deal = findDeal(db, id);
    if (!deal.invite) throw new AppError(sideChosen(deal) ? "The other person has already answered." : "Please say which side you are on first.", 409);
    requireKey(deal, other(deal.invite.side), keys[other(deal.invite.side)] ?? "");
    if (phone === person.phone) throw new AppError("That is your own number. Please enter the other person's.");
    deal.invite.phone = phone;
  });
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
  return { title, payer, worker, side, from: deal.people![other(side)]!.name, parts, dealId: deal.id };
}

function checkGuest(deal: Deal, side: Side, person: Person) {
  if (deal.people?.[other(side)]?.accountId === person.accountId) throw new AppError("This invite is for the other person. Please send them the link.", 409);
  if (deal.invite!.phone && deal.invite!.phone !== person.phone)
    throw new AppError(`This deal was sent to the number ending ${deal.invite!.phone.slice(-2)}. Please sign in with that number.`, 403);
}

/** The other person says no. The deal closes, and no money was ever held. */
export function declineDeal(token: string, person: Person): Promise<void> {
  return withLock((db) => {
    const { deal, side } = findInvite(db, token);
    checkGuest(deal, side, person);
    deal.invite = undefined;
    deal.declinedBy = person.name;
  });
}

/** The other person agrees and joins. The invite then stops working. */
export function joinDeal(token: string, person: Person): Promise<{ id: string; keys: SideKeys }> {
  return withLock((db) => {
    const { deal, side } = findInvite(db, token);
    checkGuest(deal, side, person);
    takeSide(deal, side, person);
    deal.invite = undefined;
    return { id: deal.id, keys: { [side]: side === "payer" ? deal.payerKey : deal.workerKey } };
  });
}

const stepOf = (deal: Deal, side: Side | null) => nextStep({ ...deal, bothAgreed: bothAgreed(deal), sideChosen: sideChosen(deal) }, side);
export const dealStep = stepOf;

export const isRegistered = async (phone: string) => Object.values((await readDb()).accounts).some((a) => a.phone === phone);

/** Deals sent to this person's number that they haven't answered yet. */
export async function listIncoming(person: Person): Promise<Incoming[]> {
  return Object.values((await readDb()).deals)
    .filter((d) => d.invite?.phone === person.phone)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((d) => ({ token: d.invite!.token, title: d.title, from: d[other(d.invite!.side)], side: d.invite!.side, totalPaise: totalOf(d) }));
}

/** People this person already has a deal with, newest first. */
export async function listContacts(mine: Record<string, SideKeys>, person: Person): Promise<Contact[]> {
  const { deals } = await readDb();
  const found = new Map<string, string>();
  for (const id of Object.keys(mine).reverse())
    for (const p of Object.values((Object.hasOwn(deals, id) && deals[id].people) || {})) if (p.accountId !== person.accountId && !found.has(p.phone)) found.set(p.phone, p.name);
  return [...found].map(([phone, name]) => ({ phone, name }));
}

export async function listDeals(mine: Record<string, SideKeys>): Promise<DealSummary[]> {
  const { deals } = await readDb();
  return Object.keys(mine)
    .flatMap((id) => (Object.hasOwn(deals, id) ? [deals[id]] : []))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((d) => {
      const sides = Object.keys(mine[d.id]) as Side[];
      const you = sides.length === 1 ? sides[0] : null;
      const { next, onYou, href, button } = stepOf(d, you);
      const open = d.parts.some((p) => p.status !== "PAID" && p.status !== "RELEASED");
      return {
        id: d.id,
        title: d.title,
        payer: d.payer,
        worker: d.worker,
        totalPaise: totalOf(d),
        createdAt: d.createdAt,
        sample: d.sample,
        simulated: d.payMode === "simulated",
        you,
        phone: (you && d.people?.[other(you)]?.phone) || "",
        stage: d.declinedBy ? "declined" : !open ? "finished" : d.parts.some((p) => p.status !== "DRAFT") ? "held" : "starting",
        // Deals made before these times were kept use the nearest time we know.
        parts: d.parts.map((p) => {
          const closed = p.status === "PAID" || p.status === "RELEASED";
          return {
            title: p.title,
            status: p.status,
            amountPaise: p.amountPaise,
            paidPaise: p.paidPaise,
            late: p.late,
            dueAt: p.dueAt,
            heldAt: p.status === "DRAFT" ? undefined : (p.heldAt ?? d.createdAt),
            closedAt: closed ? (p.closedAt ?? p.submission?.at ?? d.createdAt) : undefined,
          };
        }),
        next,
        onYou,
        href: button ? href : `/deal/${d.id}`,
        button,
      };
    });
}

export async function viewDeal(id: string, sides: Side[], origin: string): Promise<DealView> {
  const deal = findDeal(await readDb(), id);
  const { payerKey: _p, workerKey: _w, fundAttempt: _f, strayHolds: _s, page: _g, invitePhone: _i, people, invite, ...rest } = deal;
  const them = sides.length === 1 ? people?.[other(sides[0])] : undefined;
  return {
    ...rest,
    sides,
    bothAgreed: bothAgreed(deal),
    sideChosen: sideChosen(deal),
    usesPage: stripe.usesPage(),
    invite: invite && {
      url: `${origin}/join/${invite.token}`,
      side: invite.side,
      phone: invite.phone,
      registered: !!invite.phone && (await isRegistered(invite.phone)),
    },
    contact: them && { name: them.name, phone: them.phone },
  };
}

/** The payer agrees. With Stripe connected this first returns the address of Stripe's page, where they give a card.
 *  Called again once they are back, it asks Stripe whether the money is held, and the deal starts. */
export function fundDeal(id: string, key: string, origin: string, returned = false): Promise<{ goTo?: string }> {
  return withLock(async (db) => {
    const deal = findDeal(db, id);
    requireKey(deal, "payer", key);
    if (!bothAgreed(deal)) throw new AppError("Both people need to agree before any money is held.", 409);
    if (deal.parts.some((p) => p.status !== "DRAFT")) throw new AppError("The money for this deal is already held.", 409);

    let card: stripe.Card | undefined;
    let whole = ""; // the hold made on Stripe's page
    if (stripe.usesPage()) {
      const page = deal.page ? await stripe.readPage(deal.page) : null;
      if (page?.state !== "held") {
        if (returned) throw new AppError("Stripe hasn't held the money yet, so nothing has started. Please try again.", 409);
        deal.parts.forEach((p) => checkDeadline(p.dueAt));
        if (page?.state === "open") return { goTo: page.url };
        const at = `${origin}/deal/${deal.id}/agree?stripe=`;
        const made = await stripe.openPage({ id: deal.id, items: deal.parts.map((p) => ({ name: p.title, about: p.requirement, paise: p.amountPaise })) }, `${at}done`, `${at}back`);
        deal.page = made.id;
        return { goTo: made.url };
      }
      if (page.dealId !== deal.id || page.paise !== totalOf(deal)) throw new AppError("That payment doesn't match this deal.", 409);
      card = page.card;
      whole = page.holdId;
    }
    try {
      deal.parts.forEach((p) => checkDeadline(p.dueAt));
    } catch (e) {
      if (whole) await cancelAll(deal, [whole]);
      deal.page = undefined;
      throw e;
    }
    if (whole && deal.parts.length === 1) return start(deal, [whole]);
    if (whole && !card) throw new AppError("Stripe didn't pass on the card. Please try again.", 502);

    // A Stripe hold can be taken only once, and parts are paid one by one. So the one hold becomes one hold per part, all or nothing.
    // A part's attempt number changes only when we know how its last hold ended. If the internet dropped,
    // the same request is repeated, and Stripe returns the hold it may already have made.
    const results = await Promise.allSettled(
      deal.parts.map((p) => stripe.hold(p.amountPaise, `Proviso: ${p.title}`.slice(0, 200), `hold:${deal.id}:${p.id}:${p.holdAttempt ?? deal.fundAttempt}`, card)),
    );
    const failed = results.find((r) => r.status === "rejected");
    if (failed) {
      results.forEach((r, i) => {
        const unknown = r.status === "rejected" && r.reason instanceof AppError && r.reason.unknownOutcome;
        if (!unknown) deal.parts[i].holdAttempt = (deal.parts[i].holdAttempt ?? deal.fundAttempt) + 1;
      });
      const made = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
      const unsure = results.some((r) => r.status === "rejected" && r.reason instanceof AppError && r.reason.unknownOutcome);
      // When we can't tell, the payer's hold stays, so trying again doesn't ask for the card again.
      await cancelAll(deal, whole && !unsure ? [...made, whole] : made);
      if (!unsure) deal.page = undefined;
      const why = failed.reason instanceof AppError ? failed.reason.message : "Something went wrong.";
      if (unsure)
        throw new AppError(`${why} We can't tell yet if a hold went through. Trying again is safe: nothing is ever held twice.`, 503);
      throw new AppError(
        `${why} No money is held${deal.strayHolds.length ? ", except a hold we couldn't cancel. It will end by itself within 7 days" : ""}.`,
        402,
      );
    }
    await cancelAll(deal, whole ? [whole] : []);
    return start(deal, results.map((r) => (r as PromiseFulfilledResult<string>).value));
  });
}

/** The money is held, so the work can start. */
function start(deal: Deal, holds: string[]) {
  deal.page = undefined;
  deal.payMode = stripe.paymentMode();
  deal.parts.forEach((p, i) => {
    p.holdId = holds[i];
    p.status = "HELD";
    p.heldAt = new Date().toISOString();
  });
  return {};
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
  const close = (status: "PAID" | "RELEASED") => {
    part.status = status;
    part.closedAt = new Date().toISOString();
  };
  try {
    if (amount <= 0) {
      await stripe.cancel(part.holdId!);
      close("RELEASED");
      part.message = "The late cut left nothing to pay, so the money went back.";
      return;
    }
    const taken = await stripe.capture(part.holdId!, amount);
    if (taken === "gone") {
      close("RELEASED");
      part.message = "The hold on the card had already ended, so nothing was paid.";
      return;
    }
    close("PAID");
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
