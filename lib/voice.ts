import { randomUUID } from "node:crypto";
import { hearCommand, hearWords, type Heard } from "./ai";
import { LIMITS, SAMPLE_SPEECH } from "./config";
import { bothAgreed, createDeal, decide, fundDeal, nextStep, submitWork } from "./engine";
import { hasSpeech, readAudio } from "./evidence";
import { payablePaise, spokenRupees } from "./money";
import { allKeys, currentPerson, keysFor, saveKeys, sessionId } from "./session";
import { readDb } from "./store";
import { AppError, type Deal, type Part, type Side, type SideKeys } from "./types";

// Voice only prepares an action. Nothing happens until a separate, clear yes. Names and amounts come from here, not from the AI.

type Action = "new_deal" | "hold_money" | "submit_work" | "pay_part" | "keep_holding";
type Card = { action: Action; dealId: string; partId: string; link: string; text: string; say: string };
type Pending = Card & { id: string; owner: string; expires: number };

export type VoiceReply = {
  kind: "say" | "card" | "question" | "unclear";
  say: string;
  heard?: string;
  card?: { id: string; action: Action; partId: string; text: string };
  draft?: string; // the instruction so far, when a question is asked
  goto?: string;
};

const waiting = ((globalThis as { __provisoCards?: Map<string, Pending> }).__provisoCards ??= new Map());

const ASK = "Are you sure? Say yes or no.";
const say = (text: string, heard?: string): VoiceReply => ({ kind: "say", say: text, heard });

type Mine = { deal: Deal; keys: SideKeys }[];
async function myDeals(): Promise<Mine> {
  const { deals } = await readDb();
  return Object.entries(await allKeys())
    .flatMap(([id, keys]) => (Object.hasOwn(deals, id) ? [{ deal: deals[id], keys }] : []))
    .sort((a, b) => b.deal.createdAt.localeCompare(a.deal.createdAt))
    .slice(0, 15);
}

const mySide = (keys: SideKeys): Side | null => (keys.payer && keys.worker ? null : keys.payer ? "payer" : "worker");

/** What the AI is told about the person's deals. No phone numbers and no keys. */
const outline = (mine: Mine, openId: string) =>
  mine
    .map(({ deal: d }, i) => {
      const parts = d.parts.map((p, j) => `  part ${j + 1}: ${p.title}, ${spokenRupees(p.amountPaise)}, ${p.status}`).join("\n");
      return `deal ${i + 1}${d.id === openId ? " (open on screen now)" : ""}: ${d.title}. ${d.payer} pays ${d.worker}\n${parts}`;
    })
    .join("\n");

function describe(deal: Deal, side: Side | null) {
  const parts = deal.parts.map((p, i) => {
    const name = `Part ${i + 1}, ${p.title}: `;
    if (p.status === "PAID") return `${name}paid ${spokenRupees(p.paidPaise ?? 0)}.`;
    if (p.status === "RELEASED") return `${name}the money went back.`;
    if (p.status === "DRAFT") return `${name}${spokenRupees(p.amountPaise)}, not held yet.`;
    if (p.status === "ASK") return `${name}the AI isn't sure. ${p.verdict?.reason ?? ""}`;
    const missing = p.verdict?.verdict === "not_met" ? ` Still missing: ${p.verdict.missing || p.verdict.reason}.` : "";
    return `${name}${spokenRupees(p.amountPaise)} held.${missing}`;
  });
  return `${deal.title}. ${parts.join(" ")} ${nextStep(deal, side).next}.`;
}

function overview(mine: Mine) {
  if (!mine.length) return "You have no deals yet. Tell me who to pay, how much, and for what.";
  const turns = mine.map(({ deal, keys }) => ({ title: deal.title, ...nextStep(deal, mySide(keys)) }));
  const onYou = turns.filter((t) => t.onYou);
  if (onYou.length) return `${onYou.length === 1 ? "One deal is" : `${onYou.length} deals are`} waiting on you. ${onYou.map((t) => `${t.title}: ${t.next.replace("Your turn: ", "")}.`).join(" ")}`;
  const open = turns.filter((t) => t.next !== "Finished");
  return open.length ? `Nothing is waiting on you. ${open.map((t) => `${t.title}: ${t.next}.`).join(" ")}` : "All your deals are finished.";
}

/** Picks the part an action is about, or explains why it can't be done. */
function pickPart(deal: Deal, wanted: number, ok: (p: Part) => boolean, why: (p: Part) => string): Part {
  const named = deal.parts[wanted - 1];
  if (named) {
    if (!ok(named)) throw new AppError(why(named));
    return named;
  }
  const fits = deal.parts.filter(ok);
  if (fits.length === 1) return fits[0];
  if (fits.length) throw new AppError("Which part do you mean? Please say the part number.");
  throw new AppError(why(deal.parts.find((p) => p.status === "HELD") ?? deal.parts[0]));
}

type Drafts = Record<string, { link?: unknown; photo?: unknown }>;

/** Builds the confirmation. Also run again after the yes, to be sure nothing changed in between. */
function buildCard(action: Exclude<Action, "new_deal">, deal: Deal, keys: SideKeys, partNo: number, drafts: Drafts): Card {
  const needs: Side = action === "submit_work" ? "worker" : "payer";
  if (!keys[needs]) throw new AppError(`Only ${deal[needs]} can do that in this deal.`);
  const card = (partId: string, link: string, text: string): Card => ({ action, dealId: deal.id, partId, link, text, say: `${text} ${ASK}` });

  if (action === "hold_money") {
    if (!bothAgreed(deal)) throw new AppError("The other person needs to join and agree first.");
    if (deal.parts.some((p) => p.status !== "DRAFT")) throw new AppError("The money for this deal is already held.");
    const total = deal.parts.reduce((n, p) => n + p.amountPaise, 0);
    return card("", "", `Hold ${spokenRupees(total)} for ${deal.worker}.`);
  }
  if (action === "submit_work") {
    const ready = (p: Part) => p.status === "HELD" && !!drafts[p.id];
    const part = pickPart(deal, partNo, ready, (p) =>
      p.status === "HELD" ? "Please add a link or a photo in the box first, then say submit." : p.status === "DRAFT" ? `${deal.payer} hasn't held the money yet.` : "That part can't be submitted right now.",
    );
    const link = String(drafts[part.id].link ?? "").trim();
    return card(part.id, link, `Submit ${link || "your photo"} for part ${deal.parts.indexOf(part) + 1}, ${part.title}.`);
  }
  const part = pickPart(deal, partNo, (p) => p.status === "ASK", (p) =>
    p.status === "HELD" || p.status === "CHECKING"
      ? "You can only decide when the AI has checked the work and isn't sure. It pays by itself when the work is done."
      : p.status === "PAID" ? "That part is already paid." : "There is nothing to decide on that part.",
  );
  return action === "pay_part"
    ? card(part.id, "", `Pay ${spokenRupees(payablePaise(part, part.submission!.at))} to ${deal.worker} for ${part.title}.`)
    : card(part.id, "", `Don't pay for ${part.title} yet, and keep holding ${spokenRupees(part.amountPaise)}.`);
}

async function offer(card: Card, heard: string): Promise<VoiceReply> {
  const owner = await sessionId();
  for (const [id, p] of waiting) if (p.owner === owner || p.expires < Date.now()) waiting.delete(id); // one open question per person
  const id = randomUUID();
  waiting.set(id, { ...card, id, owner, expires: Date.now() + LIMITS.confirmSeconds * 1000 });
  return { kind: "card", say: card.say, heard, card: { id, action: card.action, partId: card.partId, text: card.text } };
}

const newDealCard = (text: string): Card => ({ action: "new_deal", dealId: "", partId: "", link: "", text, say: "Should I set up this deal? Say yes or no." });

export async function command(body: Record<string, unknown>): Promise<VoiceReply> {
  if (body.sample === true) {
    if (!(await currentPerson())) return say("Please register or sign in first, so the other person knows who you are.");
    return offer(newDealCard(SAMPLE_SPEECH), SAMPLE_SPEECH);
  }
  const wav = readAudio(body.audio);

  // Answering a question about a new deal, such as "What should Akshat deliver?"
  const draft = typeof body.draft === "string" ? body.draft.slice(0, LIMITS.chatChars) : "";
  if (draft) {
    const heard = hasSpeech(wav) ? await hearWords(wav) : "";
    if (!heard) return { ...say("I didn't hear anything. Tap the mic to try again."), draft };
    if (yesOrNo(heard) === "no") return say("Okay, I stopped.", heard);
    return makeSpokenDeal(`${draft}\n${heard}`, heard);
  }

  if (!hasSpeech(wav)) return say("I didn't hear anything. Tap the mic to try again.");
  const openId = String(body.dealId ?? "");
  const mine = await myDeals();
  const h = await hearCommand(wav, outline(mine, openId));
  if (!h.heard) return say("I didn't hear anything. Tap the mic to try again.");
  try {
    return await act(h, mine, openId, (body.drafts ?? {}) as Drafts);
  } catch (e) {
    if (e instanceof AppError) return say(e.message, h.heard);
    throw e;
  }
}

async function act(h: Heard, mine: Mine, openId: string, drafts: Drafts): Promise<VoiceReply> {
  if (h.action === "none") return say("I can set up a deal, hold money, submit work, decide on a part, or tell you what's happening. What would you like?", h.heard);
  if (h.action === "new_deal") {
    if (!(await currentPerson())) return say("Please register or sign in first, so the other person knows who you are.", h.heard);
    return offer(newDealCard(h.heard), h.heard);
  }
  const target = mine[h.deal - 1] ?? mine.find((m) => m.deal.id === openId);
  if (h.action === "status") return say(target ? describe(target.deal, mySide(target.keys)) : overview(mine), h.heard);
  const chosen = target ?? (mine.length === 1 ? mine[0] : null);
  if (!chosen) return say(mine.length ? "Which deal do you mean? Open it, or say its name." : "You have no deals yet.", h.heard);
  return offer(buildCard(h.action, chosen.deal, chosen.keys, h.part, drafts), h.heard);
}

const YES = new Set(["yes", "yeah", "yep", "yup", "haan", "han", "haanji", "sure", "confirm", "confirmed", "bilkul", "हाँ", "हां", "बिल्कुल"]);
const NO = new Set(["no", "nope", "nah", "nahi", "nahin", "nai", "na", "mat", "cancel", "stop", "ruko", "नहीं", "नही", "ना", "मत"]);
const POLITE = new Set(["please", "ji", "bhai", "yaar", "sir", "जी", "भाई"]);

/** Decided by matching words, not by the AI. Anything besides a plain yes is not a yes. */
export function yesOrNo(heard: string): "yes" | "no" | "unclear" {
  const words = heard.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const yes = words.some((w) => YES.has(w));
  const no = words.some((w) => NO.has(w));
  if (yes && words.every((w) => YES.has(w) || POLITE.has(w))) return "yes";
  return no && !yes ? "no" : "unclear";
}

export async function confirm(body: Record<string, unknown>): Promise<VoiceReply> {
  const id = String(body.id ?? "");
  const owner = await sessionId();
  const find = () => {
    const p = waiting.get(id);
    return p && p.owner === owner ? p : null;
  };
  const gone = "That question has closed, so nothing was done. Please ask again.";
  const before = find();
  if (!before || before.expires < Date.now()) return say(gone);

  let answer = body.answer === "yes" || body.answer === "no" ? body.answer : "unclear";
  let heard: string | undefined;
  if (body.audio !== undefined) {
    const wav = readAudio(body.audio);
    heard = hasSpeech(wav) ? await hearWords(wav) : "";
    answer = yesOrNo(heard);
  }
  if (answer === "unclear") return { kind: "unclear", say: "Sorry, please say just yes or no.", heard };

  const card = find(); // look again: another yes may have used it while we were listening
  if (!card) return say(gone, heard);
  waiting.delete(id);
  if (answer === "no") return say("Okay, I didn't do anything.", heard);
  try {
    if (card.action === "new_deal") {
      const text = typeof body.text === "string" && body.text.trim() ? body.text : card.text;
      return await makeSpokenDeal(text, heard);
    }
    return say(await carryOut(card, body.work), heard);
  } catch (e) {
    if (e instanceof AppError) return say(e.message, heard);
    throw e;
  }
}

async function carryOut(card: Card, workInput: unknown): Promise<string> {
  const keys = await keysFor(card.dealId);
  const deal = () => readDb().then((db) => db.deals[card.dealId]);
  const now = await deal();
  const work = (workInput ?? {}) as { photo?: unknown; note?: unknown };
  const partNo = now.parts.findIndex((p) => p.id === card.partId) + 1;
  const fresh = buildCard(card.action as Exclude<Action, "new_deal">, now, keys, partNo, card.partId ? { [card.partId]: { link: card.link, photo: true } } : {});
  if (fresh.text !== card.text) throw new AppError("The deal changed, so nothing was done. Please ask again.");

  if (card.action === "hold_money") {
    await fundDeal(card.dealId, keys.payer!);
    return `Done. The money is held. ${now.worker} is paid when each part is done.`;
  }
  if (card.action === "submit_work") await submitWork(card.dealId, keys.worker!, card.partId, card.link ? { link: card.link, note: work.note } : work);
  else await decide(card.dealId, keys.payer!, card.partId, card.action === "pay_part" ? "pay" : "hold");

  const after = await deal();
  const part = after.parts.find((p) => p.id === card.partId)!;
  if (part.status === "PAID") return `Done. ${spokenRupees(part.paidPaise ?? 0)} paid to ${after.worker}.${part.late ? " It was late, so the agreed cut was taken." : ""}`;
  if (part.status === "ASK") return `The AI isn't sure, so ${after.payer} decides. ${part.verdict?.reason ?? ""}`;
  if (card.action === "keep_holding") return "Okay. The money stays held.";
  if (part.verdict?.verdict === "not_met") return `Not done yet. The money stays held. Missing: ${part.verdict.missing || part.verdict.reason}.`;
  return part.message ?? "Done.";
}

async function makeSpokenDeal(text: string, heard?: string): Promise<VoiceReply> {
  const person = await currentPerson();
  if (!person) return say("Please register or sign in first, so the other person knows who you are.", heard);
  let made: Awaited<ReturnType<typeof createDeal>>;
  try {
    made = await createDeal(text, person, true);
  } catch (e) {
    if (e instanceof AppError && e.status === 422) return { kind: "question", say: e.message, heard, draft: text };
    throw e;
  }
  await saveKeys(made.id, made.keys);
  const deal = (await readDb()).deals[made.id];
  const total = deal.parts.reduce((n, p) => n + p.amountPaise, 0);
  const them = deal.payer === person.name ? deal.worker : deal.payer;
  return {
    kind: "say",
    heard,
    say: `The deal is ready. ${deal.payer} pays ${deal.worker} ${spokenRupees(total)}. Check it, then ask ${them} to scan the code and agree. No money is held yet.`,
    goto: `/deal/${made.id}`,
  };
}
