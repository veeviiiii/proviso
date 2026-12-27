"use client";

import { ChatCard } from "@/components/ChatCard";
import { MoneyBar } from "@/components/MoneyBar";
import { NextCard } from "@/components/NextCard";
import { PartCard } from "@/components/PartCard";
import { Button, ErrorNote, StepPage } from "@/components/ui";
import { isLate } from "@/lib/money";
import { useDeal } from "./DealProvider";
import { useHint } from "./NotNow";

/** The deal at a glance: what to do now, the money, and every part. */
export default function DealPage() {
  const { deal, as, step, busy, error, act } = useDeal();
  const hint = useHint();
  const canMakeLate = deal.sample && as === "payer" && deal.parts.some((p) => p.status === "HELD" && p.dueAt && !isLate(p.dueAt, new Date().toISOString()));
  return (
    <StepPage title={deal.title} lead={`${deal.payer} pays ${deal.worker}`} back="/" backText="Your deals">
      <NextCard step={step} hint={hint} />
      <MoneyBar parts={deal.parts} />
      {deal.contact && (
        <p className="text-muted">
          {deal.contact.name}: <a href={`tel:+91${deal.contact.phone}`}>{deal.contact.phone}</a>
        </p>
      )}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Parts of the deal</h2>
        {deal.parts.map((part, i) => (
          <PartCard key={part.id} number={i + 1} part={part} href={part.status === "DRAFT" ? undefined : `/deal/${deal.id}/part/${i + 1}`} />
        ))}
      </section>
      {canMakeLate && (
        <Button quiet disabled={!!busy} onClick={() => act("late")}>
          Make it late (demo)
        </Button>
      )}
      <ErrorNote>{error}</ErrorNote>
      <ChatCard title={deal.spoken ? "What was said" : "The chat"} chat={deal.chat} quotes={deal.parts.filter((p) => p.quoteFound).map((p) => p.quote)} />
    </StepPage>
  );
}
