import { randomUUID } from "node:crypto";
import { hearCommand, hearWords, type Heard } from "./ai";
import { LIMITS, SAMPLE_SPEECH } from "./config";
import { bothAgreed, dealStep, decide, declineDeal, fundDeal, isRegistered, joinDeal, listContacts, listIncoming, prepareDeal, saveDeal, sendInvite, submitWork, viewInvite } from "./engine";
import { hasSpeech, readAudio } from "./evidence";
import { payablePaise, spokenRupees } from "./money";
import { phoneIn, quickCommand, saysItBack, yesOrNo } from "./phrases";
import { allKeys, currentPerson, keysFor, ownOrigin, saveKeys, sessionId } from "./session";
import { readDb } from "./store";
import { AppError, type Deal, type Part, type Person, type Side, type SideKeys } from "./types";

// Voice only prepares an action. Nothing happens until a separate, clear yes. Names and amounts come from here, not from the AI.

type DealAction = "hold_money" | "submit_work" | "pay_part" | "keep_holding";
type Action = DealAction | "new_deal" | "join" | "decline" | "send_invite";
type Card = { action: Action; dealId: string; partId: string; text: string; say: string; link?: string; token?: string; phone?: string; made?: Deal; draft?: string; rupees?: number; name?: string; partNo?: number };
type Pending = Card & { id: string; owner: string; expires: number };

export type VoiceReply = {
  kind: "say" | "card" | "question" | "unclear";
  say: string;
  heard?: string;
  card?: { id: string; action: Action; partId: string; text: string };
  draft?: string; // the instruction so far, when a question is asked about a new deal
  phone?: string; // who the new deal is with, kept by the browser until the deal is made
  goto?: string;
  camera?: boolean; // open the camera, or take the photo if it is open
  back?: boolean;
  leave?: string; // Stripe's page, opened once the reply has been said
  signIn?: boolean; // they have to sign in first, which the browser can do by voice
};

const waiting = ((globalThis as { __provisoCards?: Map<string, Pending> }).__provisoCards ??= new Map());
const say = (text: string, more: Partial<VoiceReply> = {}): VoiceReply => ({ kind: "say", say: text, ...more });
const SIGN_IN = () => say("Please sign in first, so the other person knows who you are.", { goto: "/signin", signIn: true });

type Mine = { deal: Deal; keys: SideKeys }[];
async function myDeals(): Promise<Mine> {
  const { deals } = await readDb();
  return Object.entries(await allKeys())
    .flatMap(([id, keys]) => (Object.hasOwn(deals, id) ? [{ deal: deals[id], keys }] : []))
    .sort((a, b) => b.deal.createdAt.localeCompare(a.deal.createdAt))
    .slice(0, 15);
}
const mySide = (keys: SideKeys): Side | null => (keys.payer && keys.worker ? null : keys.payer ? "payer" : "worker");
const total = (deal: Deal) => deal.parts.reduce((n, p) => n + p.amountPaise, 0);

/** Which page the person is on, from its address. */
function readPath(input: unknown) {
  const url = new URL(typeof input === "string" && input.startsWith("/") ? input : "/", "http://x");
  const [, page, id, sub, n] = url.pathname.split("/");
  return {
    dealId: page === "deal" ? (id ?? "") : "",
    part: page === "deal" && sub === "part" ? Number(n) || 0 : 0,
    invitePage: page === "deal" && sub === "invite",
    token: page === "join" ? (id ?? "") : "",
    isNew: page === "new",
    telling: page === "new" && !!id, // past the "who" page: whatever is said is the deal itself
  };
}
type Page = ReturnType<typeof readPath>;

/** What the AI is told about the person's deals. No phone numbers and no keys. */
const outline = (mine: Mine, openId: string) =>
  mine
    .map(({ deal: d }, i) => {
      const parts = d.parts.map((p, j) => `  part ${j + 1}: ${p.title}, ${spokenRupees(p.amountPaise)}, ${p.status}`).join("\n");
      return `deal ${i + 1}${d.id === openId ? " (open on screen now)" : ""}: ${d.title}. ${d.payer} pays ${d.worker}\n${parts}`;
    })
    .join("\n");

function describe(deal: Deal, side: Side | null) {
  const step = dealStep(deal, side);
  const missing = deal.parts.flatMap((p, i) => (p.status === "HELD" && p.verdict?.verdict === "not_met" ? [`Part ${i + 1} is still missing: ${p.verdict.missing || p.verdict.reason}.`] : []));
  const paid = deal.parts.reduce((n, p) => n + (p.paidPaise ?? 0), 0);
  return [`${deal.title}, ${spokenRupees(total(deal))}.`, paid ? `${spokenRupees(paid)} paid so far.` : "", ...missing, `${step.onYou ? "Your turn. " : ""}${step.next}.`].filter(Boolean).join(" ");
}

async function overview(mine: Mine, person: Person | null) {
  const incoming = person ? await listIncoming(person) : [];
  if (incoming.length) return say(`${incoming[0].from} sent you a deal for ${spokenRupees(incoming[0].totalPaise)}: ${incoming[0].title}. Do you agree?`, { goto: `/join/${incoming[0].token}` });
  if (!mine.length) return say("You have no deals yet. Say, for example: pay Akshat 500 when he sends the poster.");
  const steps = mine.map(({ deal, keys }) => ({ deal, step: dealStep(deal, mySide(keys)) }));
  const first = steps.find((s) => s.step.onYou) ?? steps.find((s) => s.step.key !== "finished" && s.step.key !== "declined");
  if (!first) return say("All your deals are finished.");
  return say(`${first.deal.title}. ${first.step.onYou ? "Your turn. " : ""}${first.step.next}.`, { goto: first.step.href });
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

/** Builds the question. Also run again after the yes, to be sure nothing changed in between. */
function buildCard(action: DealAction, deal: Deal, keys: SideKeys, partNo: number, drafts: Drafts): Card {
  const needs: Side = action === "submit_work" ? "worker" : "payer";
  if (!keys[needs]) throw new AppError(`Only ${deal[needs]} can do that in this deal.`);
  const card = (partId: string, text: string, link = ""): Card => {
    const partNo = deal.parts.findIndex((p) => p.id === partId) + 1;
    const part = deal.parts[partNo - 1];
    const paise = !part ? total(deal) : action === "pay_part" ? payablePaise(part, part.submission!.at) : part.amountPaise;
    return { action, dealId: deal.id, partId, link, text, say: text, rupees: paise / 100, name: deal.worker, partNo };
  };

  if (action === "hold_money") {
    if (!bothAgreed(deal)) throw new AppError(deal.declinedBy ? `${deal.declinedBy} said no to this deal.` : `${deal[deal.invite?.side ?? "worker"]} needs to agree first.`);
    if (deal.parts.some((p) => p.status !== "DRAFT")) throw new AppError("The money for this deal is already held.");
    return card("", `Hold ${spokenRupees(total(deal))} for ${deal.worker}?`);
  }
  if (action === "submit_work") {
    const part = pickPart(deal, partNo, (p) => p.status === "HELD" && !!drafts[p.id], (p) =>
      p.status === "HELD" ? "There is nothing to send yet. Say: open the camera. Or add a link." : p.status === "DRAFT" ? `${deal.payer} hasn't held the money yet.` : "That part can't be submitted right now.",
    );
    const link = String(drafts[part.id].link ?? "").trim();
    return card(part.id, `Send ${link ? `the link ${link}` : "your photo"} for ${part.title}?`, link);
  }
  const part = pickPart(deal, partNo, (p) => p.status === "ASK", (p) =>
    p.status === "HELD" || p.status === "CHECKING"
      ? "You can only decide when the AI has checked the work and isn't sure. It pays by itself when the work is done."
      : p.status === "PAID" ? "That part is already paid." : "There is nothing to decide on that part.",
  );
  return action === "pay_part"
    ? card(part.id, `Pay ${spokenRupees(payablePaise(part, part.submission!.at))} to ${deal.worker} for ${part.title}?`)
    : card(part.id, `Keep holding ${spokenRupees(part.amountPaise)} and ask ${deal.worker} for more?`);
}

async function offer(card: Card, heard: string, goto?: string): Promise<VoiceReply> {
  const owner = await sessionId();
  for (const [id, p] of waiting) if (p.owner === owner || p.expires < Date.now()) waiting.delete(id); // one open question per person
  const id = randomUUID();
  waiting.set(id, { ...card, id, owner, expires: Date.now() + LIMITS.confirmSeconds * 1000 });
  return { kind: "card", say: card.say, heard, goto, card: { id, action: card.action, partId: card.partId, text: card.text } };
}

/** Works out a new deal from what was said, then reads it back before making it. */
async function offerNewDeal(text: string, phone: string, person: Person | null, heard: string): Promise<VoiceReply> {
  if (!person) return { ...SIGN_IN(), heard };
  let made: Deal;
  const contacts = await listContacts(await allKeys(), person);
  try {
    made = await prepareDeal({ chat: text, spoken: true, phone: phone || undefined, known: contacts.slice(0, 20).map((c) => c.name) }, person);
  } catch (e) {
    if (e instanceof AppError && e.status === 422) return { kind: "question", say: e.message, heard, draft: text, phone };
    throw e;
  }
  // "Pay Akshat ...": if exactly one earlier person has that name, it goes to them.
  if (made.invite && !made.invite.phone) {
    const first = (s: string) => s.toLowerCase().split(" ")[0];
    const same = contacts.filter((c) => first(c.name) === first(made[made.invite!.side]));
    if (same.length === 1) made.invite.phone = same[0].phone;
  }
  // The number decides who it is, not how the name was heard.
  const them = made.invite && contacts.find((c) => c.phone === made.invite!.phone);
  if (them) made[made.invite!.side] = them.name;
  const terms = made.parts.map((p) => `${spokenRupees(p.amountPaise)}: ${p.requirement.replace(/\.$/, "")}.${p.latePercent ? ` ${p.latePercent} percent less if late.` : ""}`).join(" ");
  const to = made.invite?.phone ? ` It goes to the number ending ${made.invite.phone.slice(-2)}.` : "";
  const card = `${made.payer} pays ${made.worker} ${terms}${to}`;
  return offer({ action: "new_deal", dealId: made.id, partId: "", text: card, say: `${card} Is that right?`, made, draft: text, phone }, heard);
}

export async function command(body: Record<string, unknown>): Promise<VoiceReply> {
  const person = await currentPerson();
  if (body.sample === true) return offerNewDeal(SAMPLE_SPEECH, "", person, SAMPLE_SPEECH);

  let said = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
  const wav = body.audio === undefined ? null : readAudio(body.audio);
  const nothing = say("I didn't hear anything.");
  if (wav ? !hasSpeech(wav) : !said) return nothing;

  const page = readPath(body.path);
  const draft = typeof body.draft === "string" ? body.draft.slice(0, LIMITS.chatChars) : "";
  const phone = phoneIn(String(body.phone ?? "")) ?? "";
  try {
    if (draft || page.telling) {
      if (wav) said = await hearWords(wav);
      if (!said) return { ...nothing, draft };
      const quick = quickCommand(said);
      if (yesOrNo(said) === "no") return say("Okay, I stopped.", { heard: said });
      if (!quick || quick.action === "new_deal") return await offerNewDeal(draft ? `${draft}\n${said}` : said, phone, person, said);
    }
    const mine = await myDeals();
    // A number or a known name, when that is what the page is asking for, needs no AI.
    const named = page.isNew && person ? (await listContacts(await allKeys(), person)).some((c) => sameName(said, c.name)) : false;
    const plain = said && ((phoneIn(said) && (page.isNew || page.dealId)) || (named && said.split(/\s+/).length <= 5));
    const heard: Heard = (said && toHeard(said)) || (plain && { heard: said, action: "none" as const, deal: 0, part: 0 }) || (await hearCommand(wav ?? said, outline(mine, page.dealId)));
    if (!heard.heard) return nothing;
    return await act({ ...heard, ...(toHeard(heard.heard) ?? {}), deal: heard.deal }, mine, page, person, (body.drafts ?? {}) as Drafts, phone);
  } catch (e) {
    if (e instanceof AppError) return e.status === 401 ? SIGN_IN() : say(e.message, { heard: said || undefined });
    throw e;
  }
}

/** Everyday commands are matched in code. The deal is then the one on screen. */
function toHeard(said: string): (Heard & { amount: number | null; back?: boolean }) | null {
  const phone = phoneIn(said);
  const q = quickCommand(phone ? said.replace(/[\d\s+-]{10,}/, " ") : said);
  if (!q) return null;
  return { heard: said, action: q.action === "back" ? "none" : q.action, deal: 0, part: q.part, amount: phone ? null : q.amount, back: q.action === "back" };
}

const sameName = (said: string, name: string) => said.toLowerCase().split(/[^\p{L}\p{M}]+/u).includes(name.toLowerCase().split(" ")[0]);

async function act(h: Heard & { amount?: number | null; back?: boolean }, mine: Mine, page: Page, person: Person | null, drafts: Drafts, phone: string): Promise<VoiceReply> {
  const heard = h.heard;
  if (h.back) return say("", { heard, back: true });

  const number = phoneIn(heard);
  if (number && (page.isNew || h.action === "start_new")) return say("Got it. What is the deal?", { heard, goto: "/new/deal", phone: number });
  if (number && page.dealId && person) {
    const deal = mine.find((m) => m.deal.id === page.dealId)?.deal;
    if (!deal?.invite) throw new AppError("This deal doesn't need a number.");
    const text = `Send this deal to ${number.replace(/(\d{5})(\d{5})/, "$1 $2")}?`;
    return offer({ action: "send_invite", dealId: deal.id, partId: "", text, say: `Send this deal to ${[...number].join(" ")}?`, phone: number }, heard);
  }

  const them = (page.isNew || h.action === "start_new") && person ? (await listContacts(await allKeys(), person)).find((c) => sameName(heard, c.name)) : null;
  if (them && h.action !== "new_deal") return say(`A deal with ${them.name}. What is the deal?`, { heard, goto: "/new/deal", phone: them.phone });

  // On an invite, "I agree" or "hold it" means joining.
  if (page.token && ["join", "hold_money", "decline"].includes(h.action)) return offerJoin(page.token, h.action === "decline" ? "decline" : "join", person, heard);

  switch (h.action) {
    case "none":
      return say("Sorry, I didn't get that. Say help to hear what I can do.", { heard });
    case "help":
      return say(
        person
          ? "You can say: pay Akshat 500 when he sends the poster. Hold the money. Open the camera. Submit it. What's next. Open history. Scroll down. Or say the name of any button."
          : "You can say: register me. Sign me in. Try a sample deal. How does it work. Scroll down. Or, dark mode.",
        { heard },
      );
    case "go_home":
      return say("Here are your deals.", { heard, goto: "/" });
    case "start_new":
      return person ? say("Who is the deal with? Say their mobile number, or just tell me the deal.", { heard, goto: "/new" }) : { ...SIGN_IN(), heard };
    case "new_deal":
      return offerNewDeal(heard, phone, person, heard);
    case "join":
    case "decline": {
      const incoming = person ? await listIncoming(person) : [];
      if (incoming.length === 1) return offerJoin(incoming[0].token, h.action, person, heard);
      if (incoming.length) return say("You have more than one new deal. Open the one you mean.", { heard, goto: "/" });
      if (h.action === "decline") return say("There is no new deal to say no to.", { heard });
      h = { ...h, action: "hold_money" }; // "I agree", with nothing to join, means going ahead with the money
    }
  }

  const target = mine[h.deal - 1] ?? mine.find((m) => m.deal.id === page.dealId) ?? null;
  if (h.action === "status") return target ? say(describe(target.deal, mySide(target.keys)), { heard }) : { ...(await overview(mine, person)), heard };

  // Otherwise the only deal where this is possible right now.
  const possible = (m: Mine[number]) => {
    const step = dealStep(m.deal, mySide(m.keys)).key;
    if (h.action === "hold_money") return step === "agree" && !!m.keys.payer;
    if (h.action === "submit_work" || h.action === "camera") return !!m.keys.worker && m.deal.parts.some((p) => p.status === "HELD");
    if (h.action === "pay_part" || h.action === "keep_holding") return !!m.keys.payer && m.deal.parts.some((p) => p.status === "ASK");
    return true;
  };
  const able = mine.filter(possible);
  const chosen = target ?? (able.length === 1 ? able[0] : mine.length === 1 ? mine[0] : null);
  if (!chosen) return say(!mine.length ? "You have no deals yet." : able.length ? "Which deal do you mean? Say its name." : "None of your deals are ready for that.", { heard });
  const { deal, keys } = chosen;

  if (h.action === "open_deal") return say(describe(deal, mySide(keys)), { heard, goto: `/deal/${deal.id}` });
  if (h.action === "camera") {
    if (!keys.worker) throw new AppError(`Only ${deal.worker} sends photos in this deal.`);
    const part = pickPart(deal, h.part || page.part, (p) => p.status === "HELD", () => "No part is waiting for work right now.");
    return say("", { heard, camera: true, goto: `/deal/${deal.id}/part/${deal.parts.indexOf(part) + 1}/submit` });
  }
  if (h.action === "hold_money" && h.amount && h.amount * 100 !== total(deal) && deal.parts.every((p) => p.status === "DRAFT"))
    return say(`This deal is for ${spokenRupees(total(deal))}, not ${h.amount.toLocaleString("en-IN")}. Say hold the money to go ahead.`, { heard });
  const card = buildCard(h.action as DealAction, deal, keys, h.part || page.part, drafts);
  return offer(card, heard, h.action === "hold_money" ? `/deal/${deal.id}/agree` : undefined);
}

async function offerJoin(token: string, action: "join" | "decline", person: Person | null, heard: string): Promise<VoiceReply> {
  const invite = await viewInvite(token);
  if (!person) return say(`Please register or sign in first. Then you can answer ${invite.from}.`, { heard, signIn: true });
  const paise = invite.parts.reduce((n, p) => n + p.amountPaise, 0);
  const amount = spokenRupees(paise);
  const terms = invite.side === "payer" ? `you pay ${invite.from} ${amount}` : `${invite.from} pays you ${amount}`;
  const text = action === "join" ? `Agree to ${invite.title}, where ${terms}?` : `Say no to ${invite.title}?`;
  return offer({ action, dealId: "", partId: "", text, say: text, token, rupees: paise / 100 }, heard, `/join/${token}`);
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
  if (body.audio !== undefined || body.text !== undefined) {
    const wav = body.audio === undefined ? null : readAudio(body.audio);
    heard = wav ? (hasSpeech(wav) ? await hearWords(wav) : "") : String(body.text).trim().slice(0, 2000);
    answer = yesOrNo(heard);
    if (answer === "unclear" && before.rupees !== undefined) {
      const back = saysItBack(heard, { action: before.action, rupees: before.rupees, name: before.name ?? "", part: before.partNo ?? 0 });
      if (back === "yes") answer = "yes";
      if (back === "wrong amount") return { kind: "unclear", say: `The amount is ${spokenRupees(before.rupees * 100)}. Is that okay? Yes or no?`, heard };
    }
  }
  if (answer === "unclear") {
    // "No, make it 600" while a new deal is being read back is a correction, not an answer.
    if (before.action === "new_deal" && heard && heard.split(/\s+/).length > 1 && find()) {
      waiting.delete(id);
      return offerNewDeal(`${before.draft}\n${heard}`, before.phone ?? "", await currentPerson(), heard);
    }
    return { kind: "unclear", say: "Sorry, yes or no?", heard };
  }

  const card = find(); // look again: another yes may have used it while we were listening
  if (!card) return say(gone, { heard });
  waiting.delete(id);
  if (answer === "no") return say("Okay, I didn't do anything.", { heard });
  try {
    return { ...(await carryOut(card, body.work)), heard };
  } catch (e) {
    if (e instanceof AppError) return say(e.message, { heard });
    throw e;
  }
}

/** Nothing is texted to anyone, so say so when the number isn't on Proviso yet. */
const sentTo = async (them: string, phone: string) =>
  (await isRegistered(phone)) ? `Sent to ${them}. I'll tell you when they answer.` : "That number isn't on Proviso yet. Let them scan the code on the screen, or send them the link.";

async function carryOut(card: Card, workInput: unknown): Promise<VoiceReply> {
  const person = await currentPerson();
  if (card.action === "new_deal") {
    if (!person) return SIGN_IN();
    const { id, keys } = await saveDeal(card.made!);
    await saveKeys(id, keys);
    const { invite } = card.made!;
    if (!invite) return say("The deal is ready. Which side are you on?", { goto: `/deal/${id}/side` });
    const them = card.made![invite.side];
    return invite.phone
      ? say(await sentTo(them, invite.phone), { goto: `/deal/${id}/done/sent` })
      : say(`The deal is ready. What is ${them}'s mobile number? Or let them scan the code.`, { goto: `/deal/${id}/invite` });
  }
  if (card.action === "join" || card.action === "decline") {
    if (!person) return SIGN_IN();
    if (card.action === "decline") {
      await declineDeal(card.token!, person);
      return say("Okay. You said no, and they will see that.", { goto: "/" });
    }
    const { id, keys } = await joinDeal(card.token!, person);
    await saveKeys(id, keys);
    const deal = (await readDb()).deals[id];
    return say(keys.payer ? "You agreed. Next, say hold the money." : `You agreed. I'll tell you when ${deal.payer} has held the money.`, { goto: `/deal/${id}/done/joined` });
  }

  const keys = await keysFor(card.dealId);
  if (card.action === "send_invite") {
    if (!person) return SIGN_IN();
    await sendInvite(card.dealId, keys, card.phone!, person);
    return say(await sentTo("them", card.phone!), { goto: `/deal/${card.dealId}/done/sent` });
  }

  const deal = () => readDb().then((db) => db.deals[card.dealId]);
  const now = await deal();
  const work = (workInput ?? {}) as { photo?: unknown; note?: unknown };
  const partNo = now.parts.findIndex((p) => p.id === card.partId) + 1;
  const fresh = buildCard(card.action, now, keys, partNo, card.partId ? { [card.partId]: { link: card.link, photo: true } } : {});
  if (fresh.text !== card.text) throw new AppError("The deal changed, so nothing was done. Please ask again.");
  const partPage = `/deal/${card.dealId}/part/${partNo}`;

  if (card.action === "hold_money") {
    const { goTo } = await fundDeal(card.dealId, keys.payer!, await ownOrigin());
    if (goTo) return say("Okay. Enter the card on Stripe's page. Then I'll bring you back here.", { leave: goTo });
    return say(`Done. ${spokenRupees(total(now))} is held. ${now.worker} can start.`, { goto: `/deal/${card.dealId}/done/held` });
  }
  if (card.action === "submit_work") await submitWork(card.dealId, keys.worker!, card.partId, card.link ? { link: card.link, note: work.note } : work);
  else await decide(card.dealId, keys.payer!, card.partId, card.action === "pay_part" ? "pay" : "hold");

  const after = await deal();
  const part = after.parts.find((p) => p.id === card.partId)!;
  const result =
    part.status === "PAID" ? `Done. ${spokenRupees(part.paidPaise ?? 0)} paid to ${after.worker}.${part.late ? " It was late, so the agreed cut was taken." : ""}`
    : part.status === "ASK" ? `The AI isn't sure, so ${after.payer} decides. ${part.verdict?.reason ?? ""}`
    : card.action === "keep_holding" ? "Okay. The money stays held."
    : part.verdict?.verdict === "not_met" ? `Not done yet. The money stays held. Missing: ${part.verdict.missing || part.verdict.reason}.`
    : (part.message ?? "Done.");
  return say(result, { goto: partPage });
}
