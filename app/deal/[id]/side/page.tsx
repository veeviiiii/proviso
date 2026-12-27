"use client";

import { useRouter } from "next/navigation";
import { Button, ErrorNote, StepPage } from "@/components/ui";
import type { Side } from "@/lib/types";
import { useDeal } from "../DealProvider";
import { NotNow } from "../NotNow";

export default function SidePage() {
  const router = useRouter();
  const { deal, step, busy, error, act } = useDeal();
  if (step.key !== "side" && !busy) return <NotNow />;
  const choose = async (as: Side) => (await act("side", { as })) && router.replace(`/deal/${deal.id}/invite`);
  return (
    <StepPage title="Which one are you?" lead={`In this deal, ${deal.payer} pays ${deal.worker}.`} back={`/deal/${deal.id}`} backText="See the whole deal">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button disabled={!!busy} onClick={() => choose("payer")}>
          I’m {deal.payer}, I pay
        </Button>
        <Button disabled={!!busy} onClick={() => choose("worker")}>
          I’m {deal.worker}, I do the work
        </Button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </StepPage>
  );
}
