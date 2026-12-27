"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountForm } from "@/components/AccountForm";
import { TermsList } from "@/components/TermsList";
import { Button, ErrorNote } from "@/components/ui";
import { send } from "@/lib/browser";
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

  async function join() {
    setBusy(true);
    setError("");
    try {
      const { id } = await send<{ id: string }>(`/api/join/${token}`, {});
      router.push(`/deal/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (!invite) return error ? <ErrorNote>{error}</ErrorNote> : <p className="text-muted">Opening the invite…</p>;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">
          {invite.from} wants to make a deal with you
        </h1>
        <p className="text-muted">
          {invite.title}. {invite.side === "payer" ? `You pay ${invite.from}.` : `${invite.from} pays you.`}
        </p>
      </div>
      <TermsList parts={invite.parts} />
      {info && !info.me && <AccountForm title="Register to join" onSend={act} />}
      {info?.me && (
        <div className="space-y-3">
          <p>
            Joining as {info.me.name}. {invite.side === "payer" ? "No money is held yet. That is the next step." : `${invite.from} can then hold the money.`}
          </p>
          <Button disabled={busy} onClick={join}>
            {busy ? "Joining…" : "I agree"}
          </Button>
        </div>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
