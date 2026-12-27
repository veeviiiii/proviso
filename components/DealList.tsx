import Link from "next/link";
import { formatPaise } from "@/lib/money";
import type { DealSummary } from "@/lib/types";

export function DealList({ deals }: { deals: DealSummary[] }) {
  if (!deals.length) return null;
  return (
    <section>
      <h2 className="text-lg font-semibold">Your deals</h2>
      <ul className="mt-3 space-y-2">
        {deals.map((d) => (
          <li key={d.id}>
            <Link href={`/deal/${d.id}`} className="block rounded-lg border border-line bg-surface p-4">
              <span className="flex flex-wrap justify-between gap-2 font-semibold">
                <span>{d.title}</span>
                <span>{formatPaise(d.totalPaise)}</span>
              </span>
              <span className="block text-muted">
                {d.payer} pays {d.worker}
              </span>
              <span className={`block ${d.onYou ? "font-medium text-held" : "text-muted"}`}>{d.next}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
