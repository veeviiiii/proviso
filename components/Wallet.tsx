import Link from "next/link";
import { daysLeft, heldIn, type Totals } from "@/lib/ledger";
import { formatPaise } from "@/lib/money";
import type { DealSummary } from "@/lib/types";
import { DaysRing } from "./CoinIcon";
import { Amount } from "./ui";

const METAL = [
  { "--m": "var(--metal-3)", "--n": "var(--metal-3b)", "--fg": "#fff" },
  { "--m": "var(--metal-2)", "--n": "var(--metal-2b)", "--fg": "#fff" },
  { "--m": "var(--metal-1)", "--n": "var(--metal-1b)", "--fg": "var(--wallet-2)" },
];

/** Money on hold right now: one card per deal, standing in a wallet. */
export function Wallet({ deals, totals, now }: { deals: DealSummary[]; totals: Totals; now: number }) {
  const held = deals.filter((d) => !d.sample && d.stage === "held").slice(0, 3);
  return (
    <div className="wallet">
      {held
        .map((d, i) => (
          <Link key={d.id} href={`/deal/${d.id}`} className="wcard" style={{ ...METAL[i], "--in": `${6 + i * 16}px` } as React.CSSProperties}>
            <span className="min-w-0">
              <b className="block truncate leading-tight font-semibold">{d.you === "payer" ? `To ${d.worker}` : `From ${d.payer}`}</b>
              <span className="block truncate text-[15px] opacity-90">{d.title}</span>
            </span>
            <span className="flex items-center gap-3 self-start">
              <Amount text={formatPaise(heldIn(d))} className="text-xl" />
              <DaysRing days={daysLeft(d, now) ?? 0} />
            </span>
          </Link>
        ))
        .reverse()}
      <div className="pocket">
        <div>
          <p>On hold from your card</p>
          <Amount text={formatPaise(totals.heldByYou)} className="text-5xl sm:text-6xl" />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p>{totals.heldForYou ? `${formatPaise(totals.heldForYou)} is on hold for you` : "Nothing is on hold for you"}</p>
          <p>{held.length ? "The number on a card is days left" : "Deals with money on hold stand here"}</p>
        </div>
      </div>
    </div>
  );
}
