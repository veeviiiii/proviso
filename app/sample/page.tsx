"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChatCard } from "@/components/ChatCard";
import { Button, ErrorNote, StepPage } from "@/components/ui";
import { send } from "@/lib/browser";
import { SAMPLE_CHAT } from "@/lib/config";

export default function SamplePage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function make() {
    setBusy(true);
    setError("");
    try {
      const { id } = await send<{ id: string }>("/api/deals", { chat: SAMPLE_CHAT });
      router.push(`/deal/${id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <StepPage title="A sample deal" lead="Rahul wants a website for a sweet shop. Vee builds it. You play both of them." back="/">
      <Button onClick={make} disabled={busy}>
        {busy ? "Reading the chat…" : "Make it run"}
      </Button>
      <ErrorNote>{error}</ErrorNote>
      <ChatCard title="Their chat" chat={SAMPLE_CHAT} quotes={[]} />
    </StepPage>
  );
}
