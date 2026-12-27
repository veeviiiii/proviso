"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ErrorNote, StepPage } from "@/components/ui";
import { send, shrinkPhoto } from "@/lib/browser";
import { LIMITS } from "@/lib/config";
import { dealWith } from "@/lib/drafts";
import { useAccount } from "@/lib/useAccount";

export default function WhatPage() {
  const router = useRouter();
  const { info } = useAccount();
  const [chat, setChat] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [phone, setPhone] = useState("");
  const signedOut = info && !info.me;
  useEffect(() => setPhone(dealWith.get()), []);
  useEffect(() => {
    if (signedOut) router.replace("/signin");
  }, [signedOut, router]);

  async function readShots(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    setError("");
    setBusy("shots");
    try {
      if (files.length > LIMITS.screenshots) throw new Error(`Please choose up to ${LIMITS.screenshots} screenshots.`);
      const images: string[] = [];
      for (const f of files) images.push(await shrinkPhoto(f, 2000)); // one at a time, so phones don't run out of memory
      setChat((await send<{ chat: string }>("/api/screenshots", { images })).chat);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy("");
  }

  async function make(e: React.FormEvent) {
    e.preventDefault();
    setBusy("deal");
    setError("");
    try {
      // The number isn't used until the deal has been checked on the next page.
      const { id } = await send<{ id: string }>("/api/deals", { chat });
      router.push(`/deal/${id}/invite`);
    } catch (err) {
      setError((err as Error).message);
      setBusy("");
    }
  }

  const who = info?.contacts.find((c) => c.phone === phone)?.name ?? phone;
  return (
    <StepPage title="What is the deal?" lead={`Step 2 of 3${who ? `. With ${who}` : ""}. Use any one of these.`} back="/new">
      <section className="space-y-1 rounded-lg border border-line bg-surface p-4">
        <h2 className="font-semibold">Say it</h2>
        <p className="text-muted">Tap the mic, then say “Pay Akshat 500 when he sends the poster” or “Take 500 from Yash when I deliver the lamp”.</p>
      </section>
      <section className="space-y-2 rounded-lg border border-line bg-surface p-4">
        <h2 className="font-semibold">Upload screenshots of the chat</h2>
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line px-4 py-2 font-medium focus-within:outline-2 focus-within:outline-held">
          {busy === "shots" ? "Reading the screenshots…" : `Choose screenshots (up to ${LIMITS.screenshots})`}
          <input type="file" accept="image/*" multiple disabled={!!busy} onChange={readShots} className="sr-only" />
        </label>
      </section>
      <form onSubmit={make} className="space-y-3 rounded-lg border border-line bg-surface p-4">
        <label className="block">
          <span className="mb-1 block font-semibold">Paste or type it</span>
          <textarea value={chat} onChange={(e) => setChat(e.target.value)} rows={chat ? 9 : 4} placeholder="Paste the chat where you agreed" className="w-full rounded-lg border border-line bg-bg p-3 leading-relaxed" />
        </label>
        <Button type="submit" disabled={!!busy || !chat.trim()} className="w-full sm:w-auto">
          {busy === "deal" ? "Working out the parts…" : "Next: check it"}
        </Button>
      </form>
      <ErrorNote>{error}</ErrorNote>
    </StepPage>
  );
}
