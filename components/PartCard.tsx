import Link from "next/link";
import { formatPaise } from "@/lib/money";
import type { Part, PartStatus } from "@/lib/types";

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
    <div className="space-y-2">
      <p>{part.requirement}</p>
      {part.quoteFound ? (
        <p className="border-l-2 border-held pl-3 text-muted">From the chat: “{part.quote}”</p>
      ) : (
        <p className="border-l-2 border-error pl-3 text-error">Not found in the chat, please check</p>
      )}
      {part.dueAt && (
        <p className="text-muted">
          Due {when(part.dueAt)}
          {part.latePercent > 0 && `. ${part.latePercent}% less if late`}
        </p>
      )}
    </div>
  );
}

export function PartHead({ number, part }: { number: number; part: Part }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">
        {number}. {part.title}
      </h3>
      <span className="flex items-center gap-3">
        <b className="text-lg">{formatPaise(part.amountPaise)}</b>
        <span className={`rounded-md px-2 py-1 text-sm font-medium ${STATUS[part.status].colour}`}>{STATUS[part.status].text}</span>
      </span>
    </div>
  );
}

/** One part in a list. Links to its own page when there is one. */
export function PartCard({ number, part, href }: { number: number; part: Part; href?: string }) {
  return (
    <article className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <PartHead number={number} part={part} />
      <PartTerms part={part} />
      {href && (
        <Link href={href} className="inline-flex min-h-11 items-center font-medium text-held">
          Open this part →
        </Link>
      )}
    </article>
  );
}
