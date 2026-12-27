"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountForm } from "@/components/AccountForm";
import { DealList } from "@/components/DealList";
import { Button, ErrorNote } from "@/components/ui";
import { LIMITS, SAMPLE_CHAT } from "@/lib/config";
import { send, shrinkPhoto } from "@/lib/browser";
import { useAccount } from "@/lib/useAccount";

export default function Home() {
  const router = useRouter();
  const { info, act } = useAccount();
  const [chat, setChat] = useState(SAMPLE_CHAT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);

  async function readShots(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    setError("");
    setReading(true);
    try {
      if (files.length > LIMITS.screenshots) throw new Error(`Please choose up to ${LIMITS.screenshots} screenshots.`);
      const images = await Promise.all(files.map((f) => shrinkPhoto(f, 2000)));
      setChat((await send<{ chat: string }>("/api/screenshots", { images })).chat);
    } catch (err) {
      setError((err as Error).message);
    }
    setReading(false);
  }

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
      <label className="block">
        <span className="mb-1 block font-medium">{reading ? "Reading the screenshots…" : `Or upload screenshots of the chat (up to ${LIMITS.screenshots})`}</span>
        <input type="file" accept="image/*" multiple disabled={reading} onChange={readShots} className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2" />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || reading || !chat.trim()}>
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
