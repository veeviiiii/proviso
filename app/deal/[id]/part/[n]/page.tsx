"use client";

import { NextCard } from "@/components/NextCard";
import { PartTerms } from "@/components/PartCard";
import { PartResult } from "@/components/PartResult";
import { LinkButton, StepPage } from "@/components/ui";
import { formatPaise } from "@/lib/money";
import { NotNow, useHint } from "../../NotNow";
import { usePart } from "./usePart";

/** What is happening with one part: checking, paid, not done yet, or waiting. */
export default function PartPage() {
  const { deal, as, step, busy, error, part, number, page } = usePart();
  const hint = useHint();
  if (!part || part.status === "DRAFT") return <NotNow />;
  const sending = busy === "submit";
  const mayWork = as === "worker" && part.status === "HELD" && !sending;
  const mayDecide = as === "payer" && part.status === "ASK";
  return (
    <StepPage title={`Part ${number}: ${part.title}`} lead={formatPaise(part.amountPaise)} back={`/deal/${deal.id}`} backText="See the whole deal">
      <PartResult
        part={part}
        payer={deal.payer}
        worker={deal.worker}
        simulated={deal.payMode === "simulated"}
        busy={sending}
        error={error}
        photoUrl={part.submission?.photo ? `/api/deals/${deal.id}/photo/${part.submission.id}` : ""}
      />
      {mayWork && <LinkButton href={`${page}/submit`}>{part.submission || error ? "Send it again" : "Send the work"}</LinkButton>}
      {mayDecide && <LinkButton href={`${page}/decide`}>Look and decide</LinkButton>}
      {!mayWork && !mayDecide && !sending && part.status !== "CHECKING" && <NextCard step={step} hint={hint} />}
      <section className="space-y-2 rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-semibold">What was agreed</h2>
        <PartTerms part={part} />
      </section>
    </StepPage>
  );
}
