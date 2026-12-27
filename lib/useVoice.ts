"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { send } from "./browser";
import { LIMITS } from "./config";
import { camera, dealWith, endOwnAction, ownAction, workDrafts } from "./drafts";
import { NoLiveSpeech, canHearLive, hearLive } from "./ear";
import { bestGuess, isGoodbye, pauseAfter, yesOrNo } from "./phrases";
import { chime, listen, openMic, speak, type Mic } from "./recorder";
import type { AccountInfo } from "./account";
import type { VoiceReply } from "./voice";

/** off: not running. asleep: waiting for "Hey Proviso". The rest are steps of a conversation. */
export type VoicePhase = "off" | "asleep" | "opening" | "listening" | "thinking" | "speaking";
type Said = { text: string } | { audio: string } | { answer: "yes" | "no" } | { sample: true };

const REMEMBER = "proviso_voice";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs the whole spoken conversation, so the app can be used without touching it. */
export function useVoice() {
  const router = useRouter();
  const [phase, setPhase] = useState<VoicePhase>("off");
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState<VoiceReply | null>(null);
  const [words, setWords] = useState("");
  const [error, setError] = useState("");
  const [noSound, setNoSound] = useState(false);
  const phaseRef = useRef<VoicePhase>("off");
  const running = useRef<AbortController | null>(null); // the whole session
  const step = useRef(new AbortController()); // the listening or speaking going on right now
  const injected = useRef<Said | null>(null); // a tap that answers instead of the voice
  const queue = useRef<string[]>([]); // things to tell the person, such as "Akshat agreed"
  const mic = useRef<Mic | null>(null);
  const live = useRef(true);
  const names = useRef<string[]>([]); // people this person knows, to hear their names right

  const go = useCallback((p: VoicePhase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);
  const nextStep = () => (step.current = new AbortController()).signal;
  const closeMic = () => {
    mic.current?.close();
    mic.current = null;
  };

  const talk = useCallback(
    async (text: string) => {
      go("speaking");
      setNoSound(!(await speak(text, nextStep())));
    },
    [go],
  );

  async function hear(answering: boolean, waking: boolean): Promise<Said | null> {
    const stop = nextStep();
    let said: Said | null = null;
    if (live.current) {
      const text = await hearLive({
        stop,
        onWords: (w) => {
          if (waking && phaseRef.current === "asleep") {
            setOpen(true);
            setReply(null);
            setError("");
            go("listening");
            chime(true);
          }
          setWords(w);
        },
        // Only now is the mic really open, so only now ask for words.
        onReady: () => {
          if (waking) return;
          go("listening");
          chime(true);
        },
        choose: answering ? undefined : (guesses) => bestGuess(guesses, names.current),
        endMs: (w, sure) => pauseAfter(w, answering, sure),
        startMs: waking ? undefined : 8000,
      });
      if (text !== null) said = { text };
    } else {
      mic.current ??= await openMic();
      go("listening");
      chime(true);
      const audio = await listen(mic.current, { maxMs: answering ? 7000 : LIMITS.audioSeconds * 1000, startMs: 8000, stop });
      if (audio) said = { audio };
    }
    if (injected.current) {
      said = injected.current;
      injected.current = null;
    }
    return said;
  }

  const ask = (said: Said, card: VoiceReply["card"], question: VoiceReply | null) => {
    if (card && !("sample" in said))
      return send<VoiceReply>("/api/voice/confirm", { id: card.id, ...said, ...(card.action === "submit_work" ? { work: workDrafts.get(card.partId) } : {}) });
    const drafts = Object.fromEntries(
      [...workDrafts].flatMap(([id, w]) => (w.photo || w.link?.trim() ? [[id, { link: w.photo ? "" : w.link, photo: !!w.photo }]] : [])),
    );
    return send<VoiceReply>("/api/voice", { ...said, path: location.pathname + location.search, drafts, draft: question?.draft, phone: question?.phone ?? (location.pathname.startsWith("/new") ? dealWith.get() : "") });
  };

  async function useCamera(page: string): Promise<string> {
    try {
      if (location.pathname === page && camera.current?.isOpen()) {
        await camera.current.take();
        return "Got it. Say submit it, or take another photo.";
      }
      if (location.pathname !== page) router.push(page);
      for (let i = 0; i < 40 && !(location.pathname === page && camera.current); i++) await wait(100);
      if (!camera.current) return "This part isn't ready for a photo.";
      await camera.current.open();
      return "The camera is open. Hold the work in front of it, and say take the photo.";
    } catch (e) {
      return (e as Error).message;
    }
  }

  /** The conversation itself. `first` is something already said or tapped. */
  async function run(awake: boolean, first: Said | null = null, keep: VoiceReply | null = null) {
    running.current?.abort();
    step.current.abort();
    const me = (running.current = new AbortController());
    let card = keep?.card;
    let question = keep?.kind === "question" ? keep : null;
    let misses = 0;
    let said = first;
    setError("");
    try {
      while (!me.signal.aborted) {
        // News first, such as "Akshat agreed".
        const news = queue.current.shift();
        if (news && !said && !card && !question) {
          setOpen(true);
          setReply({ kind: "say", say: news });
          await talk(news);
          awake = true;
          continue;
        }
        if (!said && !awake) {
          closeMic();
          if (!live.current) break; // without live speech there are no wake words, only the button
          setWords("");
          go("asleep");
          said = await hear(false, true);
          if (me.signal.aborted) break;
          if (!said) continue; // interrupted by news
          awake = true;
          if ("text" in said && !said.text) {
            // Called, but nothing asked.
            chime(false);
            setOpen(false);
            said = null;
            awake = false;
            continue;
          }
        }
        if (!said) {
          go("opening");
          setWords("");
          said = await hear(!!card, false);
          if (me.signal.aborted) break;
        }
        if (!said) {
          if (card && ++misses === 1) {
            await talk("Yes or no?");
            continue;
          }
          chime(false);
          card = undefined;
          question = null;
          awake = false;
          if (!injected.current) setOpen((o) => o && phaseRef.current === "listening" ? !!keepOpen.current : o);
          continue;
        }
        if ("text" in said && isGoodbye(said.text)) {
          chime(false);
          setOpen(false);
          card = undefined;
          question = null;
          said = null;
          awake = false;
          continue;
        }

        go("thinking");
        ownAction.busy = true;
        // These take a moment, so answer straight away.
        const agreed = "answer" in said ? said.answer === "yes" : "text" in said && yesOrNo(said.text) === "yes";
        const now: Record<string, string> = { submit_work: "Okay, checking it now.", hold_money: "Okay, holding it now.", pay_part: "Okay, paying now." };
        if (card && agreed && now[card.action]) void speak(now[card.action], nextStep());
        const r = await ask(said, card, question).finally(endOwnAction); // the page on screen reloads its data too
        if (me.signal.aborted) break;
        said = null;
        if (r.kind !== "unclear") {
          card = r.card;
          misses = 0;
        }
        question = r.kind === "question" || r.draft ? r : null;
        keepOpen.current = !!card;
        if (r.phone !== undefined && r.goto) dealWith.set(r.phone);
        if (r.back) router.back();
        let line = r.say;
        if (r.camera && r.goto) line = await useCamera(r.goto);
        else if (r.goto) router.push(r.goto);
        setReply({ ...r, say: line, card });
        await talk(line);
        awake = true;
      }
    } catch (e) {
      if (me.signal.aborted) return;
      if (e instanceof NoLiveSpeech) {
        live.current = false; // use recordings and the AI instead
        setError("Live speech isn't available in this browser right now, so “Hey Proviso” is off. Tap the mic to talk.");
      } else setError((e as Error).message);
      setOpen(true);
    }
    if (running.current === me) {
      closeMic();
      go("off");
    }
  }
  const keepOpen = useRef(false);

  /** The mic button: turn on, wake up, skip the talking, or finish speaking. */
  function tapMic() {
    setError("");
    if (phaseRef.current === "listening") return step.current.abort();
    if (phaseRef.current === "opening") return;
    if (phaseRef.current === "speaking") return step.current.abort();
    if (phaseRef.current === "thinking") return;
    localStorage.setItem(REMEMBER, "on");
    live.current = live.current && canHearLive();
    setOpen(true);
    const keep = reply?.card || reply?.kind === "question" ? reply : null;
    if (!keep) setReply(null);
    void run(true, null, keep);
  }

  /** Yes or No by tapping. */
  function tapAnswer(answer: "yes" | "no") {
    if (!reply?.card) return;
    if (phaseRef.current === "listening") {
      injected.current = { answer };
      step.current.abort();
    } else void run(true, { answer }, reply);
  }

  const turnOff = useCallback(() => {
    localStorage.removeItem(REMEMBER);
    running.current?.abort();
    step.current.abort();
    window.speechSynthesis?.cancel();
    closeMic();
    setOpen(false);
    setReply(null);
    setError("");
    go("off");
  }, [go]);

  // Turned on before and the mic is already allowed: start waiting for the wake words straight away.
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    const resume = async () => {
      if (document.hidden) {
        // Never listen from a tab nobody is looking at.
        if (phaseRef.current === "asleep") {
          running.current?.abort();
          step.current.abort();
          go("off");
        }
        return;
      }
      if (localStorage.getItem(REMEMBER) !== "on" || phaseRef.current !== "off" || !canHearLive() || !live.current) return;
      const allowed = await navigator.permissions?.query({ name: "microphone" as PermissionName }).catch(() => null);
      if (allowed?.state === "granted" && phaseRef.current === "off") void runRef.current(false);
    };
    void resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      running.current?.abort();
      step.current.abort();
      closeMic();
    };
  }, [go]);

  // While voice is on, tell the person when it becomes their turn or a deal ends.
  const on = phase !== "off";
  useEffect(() => {
    if (!on) return;
    let known: Map<string, string> | null = null;
    let latest = 0;
    const look = async (mine = false) => {
      const turn = ++latest;
      const info = await send<AccountInfo>("/api/account").catch(() => null);
      if (!info || turn !== latest || ownAction.busy) return;
      names.current = [...info.contacts, ...info.incoming.map((d) => ({ name: d.from }))].map((c) => c.name);
      const now = new Map([
        ...info.deals.map((d) => [d.id, d.next] as const),
        ...info.incoming.map((d) => [d.token, "new"] as const),
      ]);
      if (known && !mine) {
        for (const d of info.incoming) if (!known.has(d.token)) queue.current.push(`${d.from} sent you a deal: ${d.title}. Say I agree, or decline.`);
        for (const d of info.deals)
          if (known.has(d.id) && known.get(d.id) !== d.next && (d.onYou || /finished|said no/.test(d.next))) queue.current.push(`${d.title}. ${d.onYou ? "Your turn: " : ""}${d.next}.`);
        if (queue.current.length && phaseRef.current === "asleep") step.current.abort();
      }
      known = now;
    };
    const afterMine = () => void look(true);
    void look();
    const timer = setInterval(look, 4000);
    window.addEventListener("proviso:changed", afterMine);
    return () => {
      clearInterval(timer);
      window.removeEventListener("proviso:changed", afterMine);
    };
  }, [on]);

  const useSample = () => void run(true, { sample: true });
  const hide = () => {
    setOpen(false);
    setReply(null);
    setError("");
    if (phaseRef.current !== "off" && phaseRef.current !== "asleep") void run(false);
  };
  const show = () => setOpen(true);
  const heard = words || reply?.heard || "";
  return useMemo(
    () => ({ phase, open, reply, heard, error, noSound, tapMic, tapAnswer, turnOff, useSample, hide, show }),
    [phase, open, reply, heard, error, noSound], // eslint-disable-line
  );
}
