"use client";

import { useRouter } from "next/navigation";
import { PartTerms } from "@/components/PartCard";
import { PartResult } from "@/components/PartResult";
import { Button, ErrorNote, StepPage } from "@/components/ui";
import { formatPaise, payablePaise } from "@/lib/money";
import { NotNow } from "../../../NotNow";
import { usePart } from "../usePart";

export default function DecidePage() {
  const router = useRouter();
  const { deal, as, busy, error, act, part, number, page } = usePart();
  if (!part || as !== "payer" || (part.status !== "ASK" && !busy)) return <NotNow />;
  const decide = async (decision: "pay" | "hold") => (await act("decide", { partId: part.id, decision })) && router.replace(page);
  const amount = part.submission ? payablePaise(part, part.submission.at) : part.amountPaise;
  return (
    <StepPage title={`Is part ${number} done?`} lead="Look at what was sent, then decide." back={page}>
      <section className="space-y-2 rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-semibold">What was agreed</h2>
        <PartTerms part={part} />
      </section>
      <PartResult part={part} payer={deal.payer} worker={deal.worker} simulated={deal.payMode === "simulated"} busy={false} error="" photoUrl={part.submission?.photo ? `/api/deals/${deal.id}/photo/${part.submission.id}` : ""} />
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button disabled={!!busy} onClick={() => decide("pay")}>
          Yes, pay {deal.worker} {formatPaise(amount)}
        </Button>
        <Button quiet disabled={!!busy} onClick={() => decide("hold")}>
          Not yet, keep holding
        </Button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </StepPage>
  );
}
