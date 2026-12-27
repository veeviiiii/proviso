"use client";

import { DealList, IncomingList } from "@/components/DealList";
import { Button, LinkButton, StepPage } from "@/components/ui";
import { useAccount } from "@/lib/useAccount";

export default function Home() {
  const { info, act } = useAccount();
  if (!info) return <p className="text-muted">Loading…</p>;

  if (!info.me)
    return (
      <StepPage title="Agree the work. Hold the money. It pays itself.">
        <ol className="list-decimal space-y-2 pl-5">
          <li>Say the deal, or upload the chat where you agreed it.</li>
          <li>The other person agrees on their phone.</li>
          <li>The money is held on your card. Nobody is paid yet.</li>
          <li>They send the work, the AI checks it, and the money is paid.</li>
        </ol>
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/signin">Start: register or sign in</LinkButton>
          <LinkButton href="/sample" quiet>
            Try a sample deal first
          </LinkButton>
        </div>
        <DealList deals={info.deals} />
      </StepPage>
    );

  const waiting = info.incoming.length + info.deals.filter((d) => d.onYou).length;
  return (
    <StepPage title={`Hi ${info.me.name}`} lead={waiting ? `${waiting} ${waiting === 1 ? "deal needs" : "deals need"} you.` : info.deals.length ? "Nothing needs you right now." : "You have no deals yet. Start your first one."}>
      <IncomingList deals={info.incoming} />
      <LinkButton href="/new" className="w-full sm:w-auto">
        Start a new deal
      </LinkButton>
      <DealList deals={info.deals} />
      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
        <LinkButton href="/sample" quiet>
          Try the sample deal
        </LinkButton>
        <Button quiet onClick={() => act({ action: "signout" })}>
          Sign out
        </Button>
      </div>
    </StepPage>
  );
}
