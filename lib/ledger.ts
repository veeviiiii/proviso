import type { DealSummary, PartSummary } from "./types";

// Works out history and totals from the deals. Integer paise only. It never changes anything.

export type EntryKind = "held" | "paid" | "received" | "returned" | "unpaid";
export type Entry = { id: string; dealId: string; at: string; kind: EntryKind; paise: number; who: string; title: string; note: string; simulated: boolean };
export type Totals = { heldByYou: number; heldForYou: number; paid: number; received: number; returned: number };
export type Week = { label: string; paid: number; received: number };
export type PersonSummary = { name: string; phone: string; deals: DealSummary[]; paid: number; received: number; open: number };

const isHeld = (p: PartSummary) => p.status === "HELD" || p.status === "CHECKING" || p.status === "ASK";
/** Sample deals are play money between you and yourself, so they never count. */
const real = (deals: DealSummary[]) => deals.filter((d) => !d.sample && d.you);
const other = (d: DealSummary) => (d.you === "payer" ? d.worker : d.payer);

/** Everything that happened to money, newest first. */
export function history(deals: DealSummary[]): Entry[] {
  const all: Entry[] = [];
  for (const d of real(deals)) {
    const pays = d.you === "payer";
    d.parts.forEach((p, i) => {
      const add = (kind: EntryKind, at: string, paise: number, note = "") =>
        all.push({ id: `${d.id}-${i}-${kind}`, dealId: d.id, at, kind, paise, who: other(d), title: d.parts.length > 1 ? `${d.title}: ${p.title}` : d.title, note, simulated: d.simulated });
      if (p.heldAt) add("held", p.heldAt, p.amountPaise);
      if (!p.closedAt) return;
      const paid = p.status === "PAID" ? (p.paidPaise ?? p.amountPaise) : 0;
      if (paid) add(pays ? "paid" : "received", p.closedAt, paid, p.late ? "Late, so less was paid" : "");
      const back = p.amountPaise - paid;
      if (back > 0) add(pays ? "returned" : "unpaid", p.closedAt, back, paid ? "Cut for being late" : "The hold ended without a payment");
    });
  }
  return all.sort((a, b) => b.at.localeCompare(a.at));
}

export function totals(deals: DealSummary[]): Totals {
  const t: Totals = { heldByYou: 0, heldForYou: 0, paid: 0, received: 0, returned: 0 };
  for (const d of real(deals))
    for (const p of d.parts) {
      const pays = d.you === "payer";
      if (isHeld(p)) t[pays ? "heldByYou" : "heldForYou"] += p.amountPaise;
      if (p.status === "PAID") t[pays ? "paid" : "received"] += p.paidPaise ?? p.amountPaise;
      if (pays && p.closedAt) t.returned += p.amountPaise - (p.status === "PAID" ? (p.paidPaise ?? p.amountPaise) : 0);
    }
  return t;
}

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;
/** Days since 1970 in India, and the Monday that starts that week. */
const dayOf = (ms: number) => Math.floor((ms + IST) / DAY);
const mondayOf = (day: number) => day - ((day + 3) % 7);

/** Money paid and received in each of the last `count` weeks, oldest first. Weeks start on Monday, India time. */
export function byWeek(deals: DealSummary[], now: number, count = 8): Week[] {
  const last = mondayOf(dayOf(now));
  const weeks = Array.from({ length: count }, (_, i) => {
    const start = last - (count - 1 - i) * 7;
    const label = i === count - 1 ? "This week" : new Date(start * DAY).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
    return { label, paid: 0, received: 0 };
  });
  for (const e of history(deals)) {
    if (e.kind !== "paid" && e.kind !== "received") continue;
    const i = count - 1 - (last - mondayOf(dayOf(Date.parse(e.at)))) / 7;
    if (i >= 0 && i < count) weeks[i][e.kind] += e.paise;
  }
  return weeks;
}

/** What one coin in the graph is worth, so that no stack is higher than `most`. */
export function coinValue(weeks: Week[], most = 12): number {
  const top = Math.max(...weeks.flatMap((w) => [w.paid, w.received]));
  for (let ten = 100_00; ; ten *= 10) for (const n of [1, 2, 5]) if (top <= ten * n * most) return ten * n;
}

/** Everyone you have a deal with, most recent first. */
export function people(deals: DealSummary[]): PersonSummary[] {
  const found = new Map<string, PersonSummary>();
  for (const d of real(deals)) {
    if (!d.phone) continue; // they haven't agreed yet
    const p = found.get(d.phone) ?? { name: other(d), phone: d.phone, deals: [], paid: 0, received: 0, open: 0 };
    p.deals.push(d);
    const t = totals([d]);
    p.paid += t.paid;
    p.received += t.received;
    if (d.stage === "held" || d.stage === "starting") p.open++;
    found.set(d.phone, p);
  }
  return [...found.values()];
}

/** "Today", "Yesterday" or the date, in India time. */
export function dayName(iso: string, now: number): string {
  const ago = dayOf(now) - dayOf(Date.parse(iso));
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
}

/** Whole days until a held part must be finished: its deadline, or the end of the hold (about 7 days). Null when nothing is held. */
export function daysLeft(deal: DealSummary, now: number): number | null {
  const ends = deal.parts.filter(isHeld).map((p) => (p.dueAt ? Date.parse(p.dueAt) : Date.parse(p.heldAt!) + 7 * DAY));
  return ends.length ? Math.max(0, Math.ceil((Math.min(...ends) - now) / DAY)) : null;
}
export const heldIn = (deal: DealSummary) => deal.parts.filter(isHeld).reduce((n, p) => n + p.amountPaise, 0);
