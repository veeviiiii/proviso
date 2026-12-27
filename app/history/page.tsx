"use client";

import { useState } from "react";
import { HistoryList } from "@/components/HistoryList";
import { Tabs } from "@/components/Tabs";
import { Amount } from "@/components/ui";
import { history, totals } from "@/lib/ledger";
import { formatPaise } from "@/lib/money";
import { useAccount } from "@/lib/useAccount";

type Show = "all" | "paid" | "received" | "held" | "returned";

export default function HistoryPage() {
  const { info } = useAccount();
  const [show, setShow] = useState<Show>("all");
  const all = history(info.deals);
  const t = totals(info.deals);
  const list = show === "all" ? all : all.filter((e) => e.kind === show || (show === "returned" && e.kind === "unpaid"));
  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="text-4xl font-semibold sm:text-5xl">History</h1>
        <p className="mt-2 text-lg text-muted">Every time money was held, paid or sent back. Sample deals aren’t counted.</p>
      </div>
      <dl className="grid grid-cols-2 gap-y-6 sm:flex sm:divide-x sm:divide-line">
        {[
          ["You paid", t.paid],
          ["You received", t.received],
          ["On hold now", t.heldByYou + t.heldForYou],
          ["Came back to you", t.returned],
        ].map(([name, paise]) => (
          <div key={name} className="sm:px-7 sm:first:pl-0">
            <dt className="text-muted">{name}</dt>
            <dd>
              <Amount text={formatPaise(paise as number)} className="text-3xl" />
            </dd>
          </div>
        ))}
      </dl>
      <Tabs
        label="What to show"
        value={show}
        onChange={setShow}
        options={[
          { key: "all", name: "Everything" },
          { key: "paid", name: "You paid" },
          { key: "received", name: "You received" },
          { key: "held", name: "Held" },
          { key: "returned", name: "Not paid" },
        ]}
      />
      {list.length ? <HistoryList entries={list} now={Date.now()} /> : <p className="rounded-2xl border border-dashed border-line p-6 text-muted">{info.me ? "Nothing here yet." : "Sign in to see your history."}</p>}
    </div>
  );
}
