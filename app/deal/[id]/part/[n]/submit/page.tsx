"use client";

import { useRouter } from "next/navigation";
import { PartTerms } from "@/components/PartCard";
import { SubmitBox } from "@/components/SubmitBox";
import { StepPage } from "@/components/ui";
import { workDrafts } from "@/lib/drafts";
import { formatPaise } from "@/lib/money";
import type { Work } from "@/lib/types";
import { NotNow } from "../../../NotNow";
import { usePart } from "../usePart";

export default function SubmitPage() {
  const router = useRouter();
  const { deal, as, act, part, number, page } = usePart();
  if (!part || as !== "worker" || part.status !== "HELD") return <NotNow />;
  function submit(work: Work) {
    // The next page shows the check as it happens, and any problem with it.
    void act("submit", { partId: part.id, ...work }, page).then((ok) => ok && workDrafts.delete(part.id));
    router.push(page);
  }
  return (
    <StepPage title={`Send your work for part ${number}`} lead={`${formatPaise(part.amountPaise)} is held for you. The AI checks the work and you’re paid if it’s done.`} back={page}>
      <section className="space-y-2 rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-semibold">What you agreed to do</h2>
        <PartTerms part={part} />
        {part.verdict?.missing && <p className="font-medium text-error">Still missing: {part.verdict.missing}</p>}
      </section>
      <SubmitBox key={part.id} partId={part.id} samples={deal.sample} onSubmit={submit} />
    </StepPage>
  );
}
