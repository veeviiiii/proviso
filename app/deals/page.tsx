"use client";

import { useState } from "react";
import { DealList, IncomingList } from "@/components/DealList";
import { Tabs } from "@/components/Tabs";
import { Icon, LinkButton } from "@/components/ui";
import { useAccount } from "@/lib/useAccount";

type Show = "all" | "open" | "closed";

export default function DealsPage() {
  const { info } = useAccount();
  const [show, setShow] = useState<Show>("all");
  const isOpen = (s: string) => s === "starting" || s === "held";
  const open = info.deals.filter((d) => isOpen(d.stage));
  const closed = info.deals.filter((d) => !isOpen(d.stage));
  const list = show === "open" ? open : show === "closed" ? closed : info.deals;
  const empty = !list.length && (show === "closed" || !info.incoming.length);
  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold sm:text-5xl">Deals</h1>
          <p className="mt-2 text-lg text-muted">A purple stub means it’s your turn.</p>
        </div>
        <LinkButton href="/new" className="btn-strong!">
          <Icon name="plus" /> Start a new deal
        </LinkButton>
      </div>
      <Tabs
        label="Which deals to show"
        value={show}
        onChange={setShow}
        options={[
          { key: "all", name: "All", count: info.deals.length + info.incoming.length },
          { key: "open", name: "Open", count: open.length + info.incoming.length },
          { key: "closed", name: "Finished", count: closed.length },
        ]}
      />
      <div key={show} className="space-y-4">
        {show !== "closed" && <IncomingList deals={info.incoming} />}
        <DealList deals={list} />
        {empty && <p className="rounded-2xl border border-dashed border-line p-6 text-muted">{show === "closed" ? "No finished deals yet." : "No deals here yet."}</p>}
      </div>
      <LinkButton href="/sample" quiet>
        Try the sample deal
      </LinkButton>
    </div>
  );
}
