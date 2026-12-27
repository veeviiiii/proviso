"use client";

import { useParams } from "next/navigation";
import { InviteCard } from "@/components/InviteCard";
import { MoneyBar } from "@/components/MoneyBar";
import { NextCard } from "@/components/NextCard";
import { StepPage } from "@/components/ui";
import { formatPaise } from "@/lib/money";
import { useDeal } from "../../DealProvider";
import { NotNow, useHint } from "../../NotNow";

/** Says what just happened, and what comes next. Changes by itself when the other person acts. */
export default function DonePage() {
  const { what } = useParams<{ what: string }>();
  const { deal, step } = useDeal();
  const hint = useHint();
  const held = deal.parts.every((p) => p.status !== "DRAFT");
  const total = formatPaise(deal.parts.reduce((n, p) => n + p.amountPaise, 0));

  let title = "";
  let lead = "";
  if (deal.declinedBy) title = `${deal.declinedBy} said no`;
  else if (what === "sent" && deal.invite?.phone) {
    title = deal.invite.registered ? `Sent to ${deal[deal.invite.side]}` : "One more thing";
    lead = deal.invite.registered ? "It’s in their Proviso now. This page changes when they answer." : `${deal.invite.phone} isn’t on Proviso yet, and we don’t send an SMS. Let them scan this code and register with that number.`;
  } else if (what === "sent" && deal.bothAgreed) title = "They agreed";
  else if (what === "joined" && deal.bothAgreed) title = "You agreed";
  else if (what === "held" && held) {
    title = `${total} is held`;
    lead = `${deal.worker} hasn’t been paid. Each part is paid when its work passes the check.`;
  }
  if (!title) return <NotNow />;
  return (
    <StepPage title={title} lead={lead} back={`/deal/${deal.id}`} backText="See the whole deal">
      {deal.invite && !deal.invite.registered ? <InviteCard url={deal.invite.url} name={deal[deal.invite.side]} /> : <NextCard step={{ ...step, button: step.onYou ? step.button : "" }} hint={hint} />}
      {held && <MoneyBar parts={deal.parts} />}
    </StepPage>
  );
}
