"use client";

import Link from "next/link";
import { DealList, IncomingList } from "@/components/DealList";
import { HistoryList } from "@/components/HistoryList";
import { Icon, LinkButton } from "@/components/ui";
import { Wallet } from "@/components/Wallet";
import { WeekGraph } from "@/components/WeekGraph";
import { byWeek, history, totals } from "@/lib/ledger";
import { useAccount } from "@/lib/useAccount";

/** Your overview: what needs you, what is on hold, and what has been paid. */
export function Dashboard() {
  const { info } = useAccount();
  const now = Date.now();
  const mine = info.deals.filter((d) => d.onYou);
  const need = info.incoming.length + mine.length;
  const sums = totals(info.deals);
  const entries = history(info.deals);
  return (
    <div className="space-y-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold sm:text-5xl">Overview</h1>
          <p className="mt-2 text-lg text-muted">{need ? `${info.me!.name}, ${need} ${need === 1 ? "deal needs" : "deals need"} you` : `${info.me!.name}, nothing needs you right now`}</p>
        </div>
        <LinkButton href="/new" className="btn-strong! px-6!">
          <Icon name="plus" /> Start a new deal
        </LinkButton>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section>
          <h2 className="text-2xl font-semibold">On hold now</h2>
          <p className="mb-5 text-muted">Set aside, but not paid to anyone yet. Open a card to see its deal.</p>
          <Wallet deals={info.deals} totals={sums} now={now} />
        </section>
        <section className={need ? "max-xl:-order-1" : ""}>
          <h2 className="text-2xl font-semibold">Needs you</h2>
          <p className="mb-5 text-muted">{need ? "Open one to do the next step." : "When it’s your turn in a deal, it shows up here."}</p>
          <div className="space-y-4">
            <IncomingList deals={info.incoming} />
            <DealList deals={mine.slice(0, 3)} />
            {!need && (
              <div className="rounded-2xl border border-dashed border-line p-6">
                <p>{info.deals.length ? "You’re waiting for the other person. We’ll show it here when they’re done." : "You have no deals yet. Start one, or try a sample where you play both people."}</p>
                <LinkButton href="/sample" quiet className="mt-4">
                  Try the sample deal
                </LinkButton>
              </div>
            )}
            {mine.length > 3 && (
              <LinkButton href="/deals" quiet>
                See all {need}
              </LinkButton>
            )}
          </div>
        </section>
      </div>

      <section>
        <WeekGraph weeks={byWeek(info.deals, now)} paid={sums.paid} received={sums.received} />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-2xl font-semibold">Latest</h2>
          {entries.length > 0 && (
            <Link href="/history" className="press inline-flex min-h-11 items-center font-medium underline decoration-line decoration-2 underline-offset-4 hover:decoration-held">
              All history
            </Link>
          )}
        </div>
        {entries.length ? <HistoryList entries={entries.slice(0, 5)} now={now} /> : <p className="text-muted">Every hold and payment will be listed here.</p>}
      </section>
    </div>
  );
}
