"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { InviteCard } from "@/components/InviteCard";
import { PartCard } from "@/components/PartCard";
import { PhoneForm } from "@/components/PhoneForm";
import { LinkButton, StepPage } from "@/components/ui";
import { dealWith } from "@/lib/drafts";
import { useDeal } from "../DealProvider";
import { NotNow } from "../NotNow";

/** Check what the AI understood, then send it to the other person. */
export default function InvitePage() {
  const router = useRouter();
  const { deal, step, error, act } = useDeal();
  const [phone, setPhone] = useState<string | null>(null);
  useEffect(() => setPhone(dealWith.get()), []);
  if (step.key === "side")
    return (
      <StepPage title="Check the deal" lead="Step 3 of 3. Is this what you agreed?" back="/new/deal" backText="No, start again">
        <Parts />
        <LinkButton href={`/deal/${deal.id}/side`}>Yes. Next: say which one you are</LinkButton>
      </StepPage>
    );
  if (!deal.invite || phone === null) return deal.invite ? null : <NotNow />;

  const them = deal[deal.invite.side];
  if (deal.invite.phone) {
    return (
      <StepPage title={`Waiting for ${them}`} back={`/deal/${deal.id}`} backText="See the whole deal">
        <p>{deal.invite.registered ? `The deal is in ${them}’s Proviso, under ${deal.invite.phone}. This page changes when they answer.` : `${deal.invite.phone} isn’t on Proviso yet, and we don’t send an SMS. Let them scan this code and register with that number.`}</p>
        <InviteCard url={deal.invite.url} name={them} />
      </StepPage>
    );
  }
  async function sendTo(number: string) {
    if (!(await act("invite", { phone: number }))) return;
    dealWith.set("");
    router.push(`/deal/${deal.id}/done/sent`);
  }
  return (
    <StepPage title="Check the deal, then send it" lead={`Step 3 of 3. ${deal.payer} pays ${deal.worker}. Is this what you agreed?`} back="/new/deal" backText="No, start again">
      <Parts />
      <section className="rounded-2xl border border-held bg-surface p-5">
        <PhoneForm label={`${them}’s mobile number`} button={`Yes, send it to ${them}`} start={phone} onPhone={sendTo} />
        {error && <p role="alert" className="mt-3 text-error">{error}</p>}
      </section>
      <InviteCard url={deal.invite.url} name={them} />
    </StepPage>
  );
}

function Parts() {
  const { deal } = useDeal();
  return deal.parts.map((p, i) => <PartCard key={p.id} number={i + 1} part={p} />);
}
