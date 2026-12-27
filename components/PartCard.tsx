import { formatPaise } from "@/lib/money";
import type { Part, PartStatus, Side, Work } from "@/lib/types";
import { SubmitBox } from "./SubmitBox";
import { Button, ErrorNote } from "./ui";

const STATUS: Record<PartStatus, { text: string; colour: string }> = {
  DRAFT: { text: "Draft", colour: "bg-draft text-text" },
  HELD: { text: "Held", colour: "bg-held text-bg" },
  CHECKING: { text: "Checking", colour: "bg-held text-bg" },
  ASK: { text: "Needs a decision", colour: "bg-held text-bg" },
  PAID: { text: "Paid", colour: "bg-paid text-bg" },
  RELEASED: { text: "Money returned", colour: "bg-bg text-muted" },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

type Props = {
  number: number;
  part: Part;
  as: Side;
  payer: string;
  worker: string;
  simulated: boolean;
  busy: boolean;
  error: string;
  photoUrl: string;
  readPhoto: (file: File) => Promise<string>;
  onDraft: (work: Work) => void;
  onSubmit: (work: Work) => void;
  onDecide: (decision: "pay" | "hold") => void;
};

export function PartCard({ number, part, as, payer, worker, simulated, busy, error, photoUrl, readPhoto, onDraft, onSubmit, onDecide }: Props) {
  const { verdict, submission } = part;
  const checking = part.status === "CHECKING" || (busy && part.status === "HELD");
  return (
    <article className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {number}. {part.title}
        </h3>
        <span className="flex items-center gap-3">
          <b className="text-lg">{formatPaise(part.amountPaise)}</b>
          <span className={`rounded-md px-2 py-1 text-sm font-medium ${STATUS[part.status].colour}`}>{STATUS[part.status].text}</span>
        </span>
      </div>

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

      {checking && (
        <p role="status" className="font-medium text-held">
          {submission && part.status === "CHECKING" ? submission.step : "Sending your work"}…
        </p>
      )}

      {!checking && part.status === "PAID" && (
        <div className="space-y-1">
          <p className="font-medium text-paid">
            {formatPaise(part.paidPaise ?? 0)} paid to {worker}
            {part.late && `. ${formatPaise(part.amountPaise - (part.paidPaise ?? 0))} went back to ${payer} because it was late`}
          </p>
          {verdict && <p>{verdict.reason}</p>}
        </div>
      )}
      {!checking && part.status === "HELD" && verdict?.verdict === "not_met" && (
        <div className="space-y-1">
          <p className="font-medium text-error">Not done yet. The money stays held.</p>
          <p>{verdict.reason}</p>
          {verdict.missing && <p>What’s missing: {verdict.missing}</p>}
        </div>
      )}
      {part.status === "ASK" && (
        <div className="space-y-3">
          <p className="font-medium text-held">The AI isn’t sure, so {payer} decides.</p>
          {verdict && <p>{verdict.reason}</p>}
          {as === "payer" && (
            <div className="flex flex-wrap gap-3">
              <Button disabled={busy} onClick={() => onDecide("pay")}>
                Pay {worker}
              </Button>
              <Button quiet disabled={busy} onClick={() => onDecide("hold")}>
                Not yet, keep holding
              </Button>
            </div>
          )}
        </div>
      )}

      {submission && !checking && (
        <p className="text-sm text-muted">
          Checked: {submission.photo ? "a photo" : submission.link}, sent {when(submission.at)}
          {submission.note && `. Note: “${submission.note}”`}
        </p>
      )}
      {submission?.photo && <img src={photoUrl} alt={`Photo sent by ${worker}`} className="max-h-72 rounded-lg" />}
      {error ? <ErrorNote>{error}</ErrorNote> : !checking && part.message && <ErrorNote>{part.message}</ErrorNote>}

      {as === "worker" && part.status === "HELD" && !checking && <SubmitBox onDraft={onDraft} onSubmit={onSubmit} readPhoto={readPhoto} />}
      {part.holdId && (
        <p className="text-xs text-muted">
          {simulated ? "Simulated hold" : "Stripe test hold"}: {part.holdId}
        </p>
      )}
    </article>
  );
}
