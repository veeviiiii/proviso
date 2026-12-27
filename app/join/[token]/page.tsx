"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountForm } from "@/components/AccountForm";
import { TermsList } from "@/components/TermsList";
import { Button, ErrorNote, LinkButton, StepPage } from "@/components/ui";
import { send } from "@/lib/browser";
import { endOwnAction, ownAction } from "@/lib/drafts";
import type { Part, Side } from "@/lib/types";
import { useAccount } from "@/lib/useAccount";

type Invite = { title: string; payer: string; worker: string; side: Side; from: string; parts: Part[] };

export default function JoinPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { info, act } = useAccount();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    send<Invite>(`/api/join/${token}`).then(setInvite, (e) => setError(e.message));
  }, [token]);

  async function answer(decline: boolean) {
    setBusy(true);
    setError("");
    ownAction.busy = true;
    try {
      const r = await send<{ id?: string }>(`/api/join/${token}`, { decline });
      router.push(r.id ? `/deal/${r.id}/done/joined` : "/");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
    endOwnAction();
  }

  if (!invite)
    return error ? (
      <StepPage title="We couldn’t open this deal">
        <ErrorNote>{error}</ErrorNote>
        <LinkButton href="/">Go to your deals</LinkButton>
      </StepPage>
    ) : (
      <p className="text-muted">Opening the deal…</p>
    );
  return (
    <StepPage title={`${invite.from} wants to make a deal with you`} lead={`${invite.title}. ${invite.side === "payer" ? `You pay ${invite.from}.` : `${invite.from} pays you.`}`}>
      <TermsList parts={invite.parts} />
      {info && !info.me && <AccountForm title="First, tell us who you are" onSend={act} />}
      {info?.me && (
        <div className="space-y-3 rounded-2xl border border-held bg-surface p-5">
          <p>
            You are {info.me.name}. {invite.side === "payer" ? "Agreeing doesn’t hold any money yet. That is the next step." : `If you agree, ${invite.from} holds the money next. Then you start.`}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => answer(false)}>
              {busy ? "One moment…" : "I agree"}
            </Button>
            <Button quiet disabled={busy} onClick={() => answer(true)}>
              No, thanks
            </Button>
          </div>
        </div>
      )}
      <ErrorNote>{error}</ErrorNote>
    </StepPage>
  );
}
