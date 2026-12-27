"use client";

import { NextCard } from "@/components/NextCard";
import { StepPage } from "@/components/ui";
import { useDeal } from "./DealProvider";

/** In the sample deal one person plays both sides, so say when to switch. */
export function useHint() {
  const { deal, as, step } = useDeal();
  if (!deal.sample || step.onYou || step.key === "finished" || step.key === "checking") return undefined;
  return `This is a sample, so you play both people. Tap ${as === "payer" ? deal.worker : deal.payer} at the top to do it.`;
}

/** Shown when a step page is opened too early, too late, or by the other person. */
export function NotNow() {
  const { deal, step } = useDeal();
  const hint = useHint();
  return (
    <StepPage title="This step isn’t open right now" back={`/deal/${deal.id}`} backText={deal.title}>
      <NextCard step={step} hint={hint} />
    </StepPage>
  );
}
