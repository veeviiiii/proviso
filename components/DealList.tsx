import Link from "next/link";
import { formatPaise } from "@/lib/money";
import type { DealSummary, Incoming } from "@/lib/types";

const row = "block rounded-lg border bg-surface p-4";

export function IncomingList({ deals }: { deals: Incoming[] }) {
  if (!deals.length) return null;
  return (
    <section>
      <h2 className="text-lg font-semibold">New for you</h2>
      <ul className="mt-3 space-y-2">
        {deals.map((d) => (
          <li key={d.token}>
            <Link href={`/join/${d.token}`} className={`${row} border-held`}>
              <span className="block font-semibold">
                {d.from} sent you a deal: {d.title}
              </span>
              <span className="block text-muted">{d.side === "payer" ? `You pay ${formatPaise(d.totalPaise)}` : `You get ${formatPaise(d.totalPaise)}`}</span>
              <span className="mt-1 block font-medium text-held">Look, then agree or say no →</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DealList({ deals }: { deals: DealSummary[] }) {
  if (!deals.length) return null;
  return (
    <section>
      <h2 className="text-lg font-semibold">Your deals</h2>
      <ul className="mt-3 space-y-2">
        {[...deals].sort((a, b) => Number(b.onYou) - Number(a.onYou)).map((d) => (
          <li key={d.id}>
            <Link href={`/deal/${d.id}`} className={`${row} ${d.onYou ? "border-held" : "border-line"}`}>
              <span className="flex flex-wrap justify-between gap-2 font-semibold">
                <span>{d.title}</span>
                <span>{formatPaise(d.totalPaise)}</span>
              </span>
              <span className="block text-muted">
                {d.payer} pays {d.worker}
              </span>
              <span className={`mt-1 block ${d.onYou ? "font-medium text-held" : "text-muted"}`}>{d.next}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
