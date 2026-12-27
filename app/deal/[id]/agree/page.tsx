"use client";

import { useRouter } from "next/navigation";
import { PartCard } from "@/components/PartCard";
import { Button, ErrorNote, StepPage } from "@/components/ui";
import { formatPaise } from "@/lib/money";
import { useDeal } from "../DealProvider";
import { NotNow } from "../NotNow";

export default function AgreePage() {
  const router = useRouter();
  const { deal, as, step, busy, error, act } = useDeal();
  if (!busy && (step.key !== "agree" || as !== "payer")) return <NotNow />;
  const total = formatPaise(deal.parts.reduce((n, p) => n + p.amountPaise, 0));
  const hold = async () => (await act("fund")) && router.replace(`/deal/${deal.id}/done/held`);
  return (
    <StepPage title={`Hold ${total} for ${deal.worker}`} lead={`The money is only held on your card. ${deal.worker} is paid part by part, when the work passes the check.`} back={`/deal/${deal.id}`} backText="See the whole deal">
      <Button disabled={!!busy} onClick={hold} className="w-full sm:w-auto">
        {busy ? "Holding the money…" : `Agree and hold ${total}`}
      </Button>
      <ErrorNote>{error}</ErrorNote>
      {deal.parts.map((p, i) => (
        <PartCard key={p.id} number={i + 1} part={p} />
      ))}
    </StepPage>
  );
}
