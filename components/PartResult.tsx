import { formatPaise } from "@/lib/money";
import type { Part } from "@/lib/types";
import { when } from "./PartCard";
import { ErrorNote } from "./ui";

/** What happened to one part: being checked, paid, not done yet, or waiting for a decision. */
export function PartResult({ part, payer, worker, simulated, busy, error, photoUrl }: { part: Part; payer: string; worker: string; simulated: boolean; busy: boolean; error: string; photoUrl: string }) {
  const { verdict, submission } = part;
  const checking = part.status === "CHECKING" || (busy && part.status === "HELD");
  return (
    <section className="space-y-3">
      {checking && (
        <p role="status" className="text-xl font-semibold text-held">
          {submission && part.status === "CHECKING" ? submission.step : "Sending your work"}…
        </p>
      )}
      {part.status === "PAID" && (
        <div className="space-y-1">
          <p className="text-xl font-semibold text-paid">
            {formatPaise(part.paidPaise ?? 0)} paid to {worker}
          </p>
          {part.late && (
            <p>
              It was late, so {formatPaise(part.amountPaise - (part.paidPaise ?? 0))} went back to {payer}.
            </p>
          )}
          {verdict && <p>{verdict.reason}</p>}
        </div>
      )}
      {!checking && part.status === "HELD" && verdict?.verdict === "not_met" && (
        <div className="space-y-1">
          <p className="text-xl font-semibold text-error">Not done yet. The money stays held.</p>
          <p>{verdict.reason}</p>
          {verdict.missing && <p className="font-medium">What’s missing: {verdict.missing}</p>}
        </div>
      )}
      {!checking && part.status === "HELD" && !verdict && !error && !part.message && (
        <p className="text-lg">
          {formatPaise(part.amountPaise)} is held for {worker}. It is paid when the work is sent and passes the check.
        </p>
      )}
      {part.status === "ASK" && (
        <div className="space-y-1">
          <p className="text-xl font-semibold text-held">The AI isn’t sure, so {payer} decides.</p>
          {verdict && <p>{verdict.reason}</p>}
        </div>
      )}
      {error ? <ErrorNote>{error}</ErrorNote> : !checking && part.message && <ErrorNote>{part.message}</ErrorNote>}
      {submission && !checking && (
        <p className="text-sm text-muted">
          Checked: {submission.photo ? "a photo" : submission.link}, sent {when(submission.at)}
          {submission.note && `. Note: “${submission.note}”`}
        </p>
      )}
      {photoUrl && <img src={photoUrl} alt={`Photo sent by ${worker}`} className="max-h-96 rounded-lg" />}
      {part.holdId && (
        <p className="text-xs text-muted">
          {simulated ? (
            `Simulated hold: ${part.holdId}`
          ) : (
            <a href={`https://dashboard.stripe.com/test/payments/${part.holdId}`} target="_blank" rel="noreferrer" title="Opens this payment for whoever owns the Stripe account" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-text">
              Stripe test hold: {part.holdId}
            </a>
          )}
        </p>
      )}
    </section>
  );
}
