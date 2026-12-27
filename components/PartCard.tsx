import { formatPaise } from "@/lib/money";
import type { Part, PartStatus } from "@/lib/types";
import { Ticket } from "./Ticket";
import { Amount } from "./ui";

const STATUS: Record<PartStatus, { text: string; colour: string }> = {
  DRAFT: { text: "Draft", colour: "bg-draft text-text" },
  HELD: { text: "Held", colour: "bg-held text-bg" },
  CHECKING: { text: "Checking", colour: "bg-held text-bg" },
  ASK: { text: "Needs a decision", colour: "bg-held text-bg" },
  PAID: { text: "Paid", colour: "bg-paid text-bg" },
  RELEASED: { text: "Money returned", colour: "bg-bg text-muted" },
};

export const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** What was agreed for one part: the work, the money, and the words it came from. */
export function PartTerms({ part }: { part: Part }) {
  return (
    <span className="block space-y-2">
      <span className="block">{part.requirement}</span>
      {part.quoteFound ? (
        <span className="block border-l-2 border-held pl-3 text-muted">From the chat: “{part.quote}”</span>
      ) : (
        <span className="block border-l-2 border-error pl-3 text-error">Not found in the chat, please check</span>
      )}
      {part.dueAt && (
        <span className="block text-muted">
          Due {when(part.dueAt)}
          {part.latePercent > 0 && `. ${part.latePercent}% less if late`}
        </span>
      )}
    </span>
  );
}

/** One part, as a ticket with its money on the stub. Opens its own page when there is one. */
export function PartCard({ number, part, href }: { number: number; part: Part; href?: string }) {
  return (
    <Ticket
      code={part.id}
      href={href}
      done={part.status === "PAID"}
      stub={
        <>
          <Amount text={formatPaise(part.amountPaise)} className="block text-xl" />
          <span className={`mt-1 inline-block rounded-md px-2 py-0.5 text-sm font-medium ${STATUS[part.status].colour}`}>{STATUS[part.status].text}</span>
        </>
      }
    >
      <span className="mb-2 block text-lg leading-snug font-semibold">
        {number}. {part.title}
      </span>
      <PartTerms part={part} />
      {href && <span className="mt-3 block font-medium text-held">Open this part →</span>}
    </Ticket>
  );
}
