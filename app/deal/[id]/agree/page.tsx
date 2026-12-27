"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PartCard } from "@/components/PartCard";
import { Button, ErrorNote, StepPage } from "@/components/ui";
import { formatPaise } from "@/lib/money";
import { useDeal } from "../DealProvider";
import { NotNow } from "../NotNow";

export default function AgreePage() {
  const router = useRouter();
  const { deal, as, step, busy, error, act } = useDeal();
  const [back, setBack] = useState("");
  const asked = useRef(false);
  const ready = step.key === "agree" && deal.sides.includes("payer");
  const hold = async (returned = false) => (await act("fund", { as: "payer", returned })) && router.replace(`/deal/${deal.id}/done/held`);

  // Back from Stripe's page. The server asks Stripe what happened, and only then does the work start.
  useEffect(() => {
    const from = new URLSearchParams(location.search).get("stripe");
    if (!from || asked.current) return;
    asked.current = true;
    history.replaceState(null, "", location.pathname);
    setBack(from);
    if (from === "done") void (ready ? hold(true) : router.replace(`/deal/${deal.id}`));
  }); // eslint-disable-line

  if (!busy && (step.key !== "agree" || as !== "payer")) return <NotNow />;
  const total = formatPaise(deal.parts.reduce((n, p) => n + p.amountPaise, 0));
  return (
    <StepPage title={`Hold ${total} for ${deal.worker}`} lead={`The money is only held on your card. ${deal.worker} is paid part by part, when the work passes the check.`} back={`/deal/${deal.id}`} backText="See the whole deal">
      <Button disabled={!!busy} onClick={() => void hold()} className="w-full sm:w-auto">
        {!busy ? `Agree and hold ${total}` : deal.usesPage && back !== "done" ? "Opening Stripe…" : "Holding the money…"}
      </Button>
      {back === "back" && !busy && !error && <p>You left Stripe’s page before the money was held. Nothing is held yet.</p>}
      {deal.usesPage && (
        <p className="text-muted">
          Stripe’s own page opens and asks for a card. This is test mode, so don’t use a real one: type <span className="whitespace-nowrap">4242 4242 4242 4242</span>, any future date and any CVC.
        </p>
      )}
      <ErrorNote>{error}</ErrorNote>
      {deal.parts.map((p, i) => (
        <PartCard key={p.id} number={i + 1} part={p} />
      ))}
    </StepPage>
  );
}
