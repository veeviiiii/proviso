import { formatPaise } from "@/lib/money";
import type { DealSummary, Incoming } from "@/lib/types";
import { Ticket, ticketNo } from "./Ticket";
import { Amount } from "./ui";

/** Deals someone sent you that you haven't answered. */
export function IncomingList({ deals }: { deals: Incoming[] }) {
  return deals.map((d) => (
    <Ticket
      key={d.token}
      code={d.token}
      href={`/join/${d.token}`}
      mine
      stub={
        <>
          <Amount text={formatPaise(d.totalPaise)} className="block text-xl" />
          <small>{d.side === "payer" ? "you would pay" : "you would get"}</small>
        </>
      }
    >
      <span className="block text-lg leading-snug font-semibold">
        {d.from} sent you a deal: {d.title}
      </span>
      <span className="mt-2 block font-medium text-held">Look, then agree or say no →</span>
    </Ticket>
  ));
}

const STAGE: Record<DealSummary["stage"], string> = { starting: "not held yet", held: "held", finished: "finished", declined: "said no" };

/** Your deals as tickets. The ones waiting for you have a purple stub and come first. */
export function DealList({ deals }: { deals: DealSummary[] }) {
  return [...deals]
    .sort((a, b) => Number(b.onYou) - Number(a.onYou))
    .map((d) => (
      <Ticket
        key={d.id}
        code={d.id}
        href={d.onYou ? d.href : `/deal/${d.id}`}
        mine={d.onYou}
        done={d.stage === "finished"}
        stub={
          <>
            <Amount text={formatPaise(d.totalPaise)} className="block text-xl" />
            <small>{STAGE[d.stage]}</small>
          </>
        }
      >
        <span className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="text-lg leading-snug font-semibold">{d.title}</span>
          <span className="ticket-no hidden sm:block">{d.sample ? "Sample" : ticketNo(d.id)}</span>
        </span>
        <small className="mt-0.5">
          {d.payer} pays {d.worker}
        </small>
        <span className={`mt-2 block leading-snug ${d.onYou ? "font-medium text-held" : ""}`}>{d.onYou ? `Your turn: ${d.next} →` : d.next}</span>
      </Ticket>
    ));
}
