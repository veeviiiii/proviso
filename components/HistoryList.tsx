import Link from "next/link";
import { dayName, type Entry, type EntryKind } from "@/lib/ledger";
import { formatPaise } from "@/lib/money";
import { CoinIcon } from "./CoinIcon";
import { Amount } from "./ui";

const SAYS: Record<EntryKind, (who: string) => string> = {
  held: (w) => `Held, with ${w}`,
  paid: (w) => `You paid ${w}`,
  received: (w) => `${w} paid you`,
  returned: () => "Came back to you",
  unpaid: (w) => `Not paid by ${w}`,
};

/** What happened to money, day by day. Each line opens its deal. */
export function HistoryList({ entries, now }: { entries: Entry[]; now: number }) {
  const days: { day: string; entries: Entry[] }[] = [];
  for (const e of entries) {
    const day = dayName(e.at, now);
    if (days.at(-1)?.day !== day) days.push({ day, entries: [] });
    days.at(-1)!.entries.push(e);
  }
  return days.map((d) => (
    <section key={d.day} className="border-t border-line sm:grid sm:grid-cols-[132px_minmax(0,1fr)]">
      <h3 className="pt-4 text-muted sm:pt-5">{d.day}</h3>
      <ul className="divide-y divide-line">
        {d.entries.map((e) => (
          <li key={e.id}>
            <Link href={`/deal/${e.dealId}`} className="press group flex min-h-[4.5rem] items-center gap-4 py-3">
              <CoinIcon kind={e.kind} />
              <span className="min-w-0 flex-1">
                <span className="block leading-snug font-medium group-hover:underline">{SAYS[e.kind](e.who)}</span>
                <span className="block leading-snug text-muted">
                  {e.title}
                  {e.note && `. ${e.note}`}
                  {e.simulated && ". Simulated"}
                </span>
              </span>
              <Amount text={formatPaise(e.paise)} className={`text-xl ${e.kind === "held" || e.kind === "unpaid" ? "text-muted" : ""}`} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));
}
