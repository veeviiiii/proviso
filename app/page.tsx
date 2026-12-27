"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountForm } from "@/components/AccountForm";
import { DealList } from "@/components/DealList";
import { Button, ErrorNote } from "@/components/ui";
import { SAMPLE_CHAT } from "@/lib/config";
import { send } from "@/lib/browser";
import { useAccount } from "@/lib/useAccount";

export default function Home() {
  const router = useRouter();
  const { info, act } = useAccount();
  const [chat, setChat] = useState(SAMPLE_CHAT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function makeDeal(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id } = await send<{ id: string }>("/api/deals", { chat });
      router.push(`/deal/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
    {info?.me && (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          Signed in as <b>{info.me.name}</b>
        </p>
        <Button quiet onClick={() => act({ action: "signout" })}>
          Sign out
        </Button>
      </div>
    )}
    <form onSubmit={makeDeal} className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Paste the chat where you agreed the deal</h1>
        <p className="mt-1 text-muted">Hindi, English or a mix is fine. You check everything before any money is held.</p>
      </div>
      <label className="block">
        <span className="sr-only">Chat</span>
        <textarea
          value={chat}
          onChange={(e) => setChat(e.target.value)}
          rows={11}
          className="w-full rounded-lg border border-line bg-surface p-4 leading-relaxed"
        />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || !chat.trim()}>
          {busy ? "Reading the chat…" : "Make it run"}
        </Button>
        {chat !== SAMPLE_CHAT && !busy && (
          <Button type="button" quiet onClick={() => setChat(SAMPLE_CHAT)}>
            Use the sample chat
          </Button>
        )}
      </div>
    </form>
    {info && !info.me && <AccountForm title="Register to make your own deals" onSend={act} />}
    {info && <DealList deals={info.deals} />}
    </div>
  );
}
