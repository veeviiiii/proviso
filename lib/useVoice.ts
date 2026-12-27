"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { send } from "./browser";
import { LIMITS } from "./config";
import { workDrafts } from "./drafts";
import { listen, openMic, speak, type Mic } from "./recorder";
import type { VoiceReply } from "./voice";

export type VoicePhase = "idle" | "listening" | "thinking" | "speaking";

/** Runs one spoken conversation: command, reply aloud, yes or no. */
export function useVoice() {
  const router = useRouter();
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [reply, setReply] = useState<VoiceReply | null>(null);
  const [text, setText] = useState(""); // the new-deal wording, which can be edited
  const [error, setError] = useState("");
  const textRef = useRef("");
  textRef.current = text;
  const mic = useRef<Mic | null>(null);
  const run = useRef(new AbortController()); // the conversation going on now
  const ear = useRef(new AbortController()); // the recording going on now

  const stopAll = useCallback(() => {
    run.current.abort();
    ear.current.abort();
    mic.current?.close();
    mic.current = null;
  }, []);
  useEffect(() => stopAll, [stopAll]);

  /** Starts a new conversation and cancels any earlier one. */
  function begin() {
    run.current.abort();
    ear.current.abort();
    run.current = new AbortController();
    setError("");
    return run.current.signal;
  }

  async function hear(me: AbortSignal, maxMs: number, startMs: number) {
    ear.current = new AbortController();
    setPhase("listening");
    const audio = await listen(mic.current!, { maxMs, startMs, stop: ear.current.signal });
    return me.aborted ? null : audio;
  }

  const drafts = () =>
    Object.fromEntries([...workDrafts].flatMap(([id, w]) => (w.photo || w.link?.trim() ? [[id, { link: w.photo ? "" : w.link, photo: !!w.photo }]] : [])));

  async function follow(me: AbortSignal, first: VoiceReply, handsFree: boolean) {
    let r = first;
    let unclear = 0;
    let card = r.card;
    while (!me.aborted) {
      setReply({ ...r, card: r.kind === "unclear" || r.kind === "card" ? card : undefined });
      if (r.card?.action === "new_deal") setText(r.card.text);
      if (r.goto) router.push(r.goto);
      setPhase("speaking");
      await speak(r.say, me);
      if (me.aborted || r.kind === "say" || !handsFree) break;

      if (r.kind === "question") {
        const audio = await hear(me, LIMITS.audioSeconds * 1000, 8000);
        if (!audio) break;
        setPhase("thinking");
        r = await send<VoiceReply>("/api/voice", { audio, draft: r.draft });
        card = undefined;
        continue;
      }
      // Waiting for yes or no. After two unclear tries the card stays, for a tap.
      if (r.kind === "unclear" && ++unclear > 1) break;
      const audio = await hear(me, 6000, 6000);
      if (me.aborted) return;
      if (!audio) {
        r = { kind: "unclear", say: "I didn't hear you. Please say yes or no." };
        if (unclear >= 1) break;
        continue;
      }
      setPhase("thinking");
      r = await answerCard(card!, { audio });
      if (r.card) card = r.card;
    }
    if (!me.aborted) finish();
  }

  const answerCard = (card: NonNullable<VoiceReply["card"]>, how: { audio: string } | { answer: "yes" | "no" }) =>
    send<VoiceReply>("/api/voice/confirm", {
      id: card.id,
      ...how,
      ...(card.action === "new_deal" ? { text: textRef.current } : {}),
      ...(card.action === "submit_work" ? { work: workDrafts.get(card.partId) } : {}),
    });

  function finish() {
    setPhase("idle");
    mic.current?.close();
    mic.current = null;
  }

  async function guard(me: AbortSignal, fn: () => Promise<void>) {
    try {
      await fn();
    } catch (e) {
      if (me.aborted) return;
      setError((e as Error).message);
      finish();
    }
  }

  /** The mic button: start, or stop recording early. */
  function talk() {
    if (phase === "listening") return ear.current.abort();
    const question = reply?.kind === "question" ? reply.draft : undefined;
    const me = begin();
    setOpen(true);
    if (!question) setReply(null);
    window.speechSynthesis?.speak(new SpeechSynthesisUtterance("")); // phones allow speech only after a tap
    guard(me, async () => {
      setPhase("thinking");
      const opened = mic.current ?? (await openMic());
      if (me.aborted) return opened.close();
      mic.current = opened;
      const audio = await hear(me, LIMITS.audioSeconds * 1000, 8000);
      if (me.aborted) return;
      if (!audio) {
        setError("I didn't hear anything. Tap the mic and try again.");
        return finish();
      }
      setPhase("thinking");
      const dealId = /^\/deal\/(\w+)/.exec(pathRef.current)?.[1];
      await follow(me, await send<VoiceReply>("/api/voice", { audio, dealId, drafts: drafts(), draft: question }), true);
    });
  }

  function useSample() {
    const me = begin();
    guard(me, async () => {
      setPhase("thinking");
      await follow(me, await send<VoiceReply>("/api/voice", { sample: true }), false);
    });
  }

  /** Yes or No by tapping. */
  function tap(answer: "yes" | "no") {
    const card = reply?.card;
    if (!card) return;
    const me = begin();
    guard(me, async () => {
      setPhase("thinking");
      await follow(me, await answerCard(card, { answer }), !!mic.current);
    });
  }

  /** Stop listening for yes or no while the person edits the wording. */
  function edit(value: string) {
    if (phase !== "idle") {
      begin();
      finish();
    }
    setText(value);
  }

  function close() {
    stopAll();
    window.speechSynthesis?.cancel();
    setPhase("idle");
    setOpen(false);
    setReply(null);
    setError("");
  }

  return { open, phase, reply, text, error, talk, tap, edit, close, useSample, show: () => setOpen(true) };
}
