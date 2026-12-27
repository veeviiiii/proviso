"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { send } from "./browser";
import { LIMITS } from "./config";
import { camera, dealWith, endOwnAction, ownAction, signInForm, workDrafts } from "./drafts";
import { NoLiveSpeech, canHearLive, hearLive } from "./ear";
import { findByName, scrollPage, setTheme, typeInBox, untype } from "./hands";
import { bestGuess, digitsIn, isGoodbye, nameIn, onlyDigits, pageCommand, pauseAfter, phoneIn, pinIn, quickCommand, yesOrNo } from "./phrases";
import { chime, listen, openMic, speak, type Mic } from "./recorder";
import { questionOf, signInFailed, signInTurn, startTalk, type Talk, type Turn } from "./signin-talk";
import { useAccount } from "./useAccount";
import type { AccountInfo } from "./account";
import type { VoiceReply } from "./voice";

/** off: not running. asleep: waiting for "Hey Proviso". The rest are steps of a conversation. */
export type VoicePhase = "off" | "asleep" | "opening" | "listening" | "thinking" | "speaking";
type Said = { text: string } | { audio: string } | { answer: "yes" | "no" } | { sample: true };

const REMEMBER = "proviso_voice";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const saysPin = (heard: string) => /\bpin\b/i.test(heard) && digitsIn(heard) !== "";

/** Runs the whole spoken conversation, so the app can be used without touching it. */
export function useVoice() {
  const router = useRouter();
  const { info } = useAccount();
  const account = useRef(info);
  account.current = info;
  const [phase, setPhase] = useState<VoicePhase>("off");
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState<VoiceReply | null>(null);
  const [words, setWords] = useState("");
  const [error, setError] = useState("");
  const [noSound, setNoSound] = useState(false);
  const [wakes, setWakes] = useState(true); // this browser can wait for "Hey Proviso"
  const phaseRef = useRef<VoicePhase>("off");
  const running = useRef<AbortController | null>(null); // the whole session
  const step = useRef(new AbortController()); // the listening or speaking going on right now
  const injected = useRef<Said | null>(null); // a tap that answers instead of the voice
  const queue = useRef<string[]>([]); // things to tell the person, such as "Akshat agreed"
  const mic = useRef<Mic | null>(null);
  const live = useRef(true);
  const names = useRef<string[]>([]); // people this person knows, to hear their names right
  const signing = useRef<Talk | null>(null); // signing in by voice, if that is going on
  const askedFor = useRef(""); // what they wanted before they had to sign in
  const [secret, setSecret] = useState(false); // a PIN is being said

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

  /** Keeps the sign-in conversation and the form on the page the same. */
  function setSigning(t: Talk | null) {
    signing.current = t;
    signInForm.current?.fill(t ?? { step: "which", pin: "" });
    setSecret(t?.step === "pin" || t?.step === "again");
  }

  /** Shows the words while they are being said: in the sign-in form, in the box they are for, or in the voice panel. */
  function showLive(w: string, answering: boolean) {
    const t = signing.current;
    const shown = saysPin(w) ? w.replace(/\bpin\b.*$/i, "PIN ••••••") : w;
    if (!t || !signInForm.current) {
      setWords(shown);
      if (!answering) typeInBox(w, false);
      return;
    }
    const digits = digitsIn(w);
    const pin = t.step === "pin" || t.step === "again";
    setWords(pin ? "•".repeat(Math.min(6, digits.length)) : shown); // a PIN is never written out
    if (t.step === "name") signInForm.current.fill({ name: nameIn(w) ?? "" });
    if (t.step === "phone") signInForm.current.fill({ phone: phoneIn(w) ?? digits.slice(0, 12) });
    if (pin) signInForm.current.fill({ pin: (pinIn(w) ?? digits).slice(0, 6) });
  }

  async function hear(answering: boolean, waking: boolean): Promise<Said | null> {
    const stop = nextStep();
    const step = signInForm.current ? signing.current?.step : undefined;
    const whole = step === "phone" ? phoneIn : step === "pin" || step === "again" ? pinIn : null; // digits we expect, if any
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
          showLive(w, answering);
        },
        // Only now is the mic really open, so only now ask for words.
        onReady: () => {
          if (waking) return;
          go("listening");
          chime(true);
        },
        choose: answering || step === "name" ? undefined : (guesses) => (whole ? (guesses.find(whole) ?? guesses[0]) : bestGuess(guesses, names.current)),
        endMs: (w, sure) => (whole ? (whole(w) ? 500 : digitsIn(w) ? 2400 : 1000) : pauseAfter(w, answering, sure)),
        startMs: waking ? undefined : step ? 11_000 : 8000,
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

  /** Starts signing in by voice, on the form of this page or on the sign-in page. Returns the first question. */
  async function startSignIn(isNew: boolean | null, first = ""): Promise<string> {
    if (!signInForm.current) router.push("/signin");
    for (let i = 0; i < 150 && !signInForm.current; i++) await wait(100); // a slow phone can take a while to open the page
    if (!live.current || !signInForm.current) return `${first} Please type your number and PIN here.`.trim();
    const { talk, say } = startTalk(isNew);
    setSigning(talk);
    return `${first} ${say}`.trim();
  }

  /** One answer in the sign-in conversation. The PIN goes straight to our own sign-in, the same way the button sends it. */
  async function takeTurn(turn: Turn): Promise<{ say: string; next?: Said }> {
    setSigning(turn.talk);
    if (!turn.ready || !turn.talk || !signInForm.current) return turn;
    go("thinking");
    ownAction.busy = true;
    try {
      await signInForm.current.send(turn.talk);
      setSigning(null);
      setWords("");
      const { me } = await send<AccountInfo>("/api/account");
      const [asked, joining] = [askedFor.current, location.pathname.startsWith("/join/")];
      askedFor.current = "";
      return { say: `You're in, ${me?.name}.${joining && !asked ? " Say I agree, or decline." : ""}`, next: asked ? { text: asked } : joining ? undefined : { text: "what's next" } };
    } catch (e) {
      const { talk, say } = signInFailed(turn.talk, (e as { status?: number }).status, (e as Error).message);
      setSigning(talk);
      return { say };
    } finally {
      endOwnAction();
    }
  }

  /** Presses something, and says which page it led to. */
  async function press(target: HTMLElement): Promise<string> {
    const from = location.pathname;
    const leads = target instanceof HTMLAnchorElement && target.pathname !== from;
    target.click();
    await wait(100);
    // Links always lead somewhere. A button may, once it stops being busy.
    for (let i = 0; location.pathname === from && i < (leads || (target as HTMLButtonElement).disabled ? 150 : 4); i++) await wait(100);
    if (location.pathname === from) return "";
    await wait(250);
    return document.querySelector("main h1")?.textContent ?? "";
  }

  /** Whatever the page can do by itself, without asking the server. Null means: ask the server. */
  async function onPage(text: string, hasCard: boolean): Promise<{ say: string; next?: Said } | null> {
    const { me } = account.current;
    const cmd = pageCommand(text);
    if (cmd) untype();
    if (cmd?.do === "scroll") return (scrollPage(cmd.to), { say: "" });
    if (cmd?.do === "theme") return (setTheme(cmd.to), { say: "" });
    if (hasCard) return null;
    if (signing.current && !signInForm.current) setSigning(null); // they left that page
    if (signing.current && (!cmd || !["open", "read"].includes(cmd.do))) return takeTurn(signInTurn(signing.current, text));
    if (cmd?.do === "signin" || cmd?.do === "register") return { say: me ? `You're already signed in, ${me.name}.` : await startSignIn(cmd.do === "register") };
    if (cmd?.do === "signout") {
      if (!me) return { say: "You're not signed in." };
      document.querySelector<HTMLElement>("[data-signout]")?.click(); // the button at the top of every page
      for (let i = 0; i < 150 && account.current.me; i++) await wait(100);
      return { say: account.current.me ? "That didn't work. Please try again." : "You're signed out." };
    }
    if (cmd?.do === "back") return (router.back(), { say: "" });
    if (cmd?.do === "read") {
      const all = (document.querySelector("main")?.innerText ?? "").replace(/\s+/g, " ").trim();
      return { say: all.length > 400 ? `${all.slice(0, all.lastIndexOf(" ", 400))}. That's the start of it.` : all };
    }
    if (cmd?.do === "flip") return (document.querySelector<HTMLElement>("button.coin")?.click(), { say: "" });
    if (cmd?.do === "open") {
      const place = cmd.href.startsWith("/#") ? document.querySelector(cmd.href.slice(1)) : null;
      if (place) place.scrollIntoView({ behavior: "smooth" });
      else if (!cmd.href.startsWith("/#")) router.push(cmd.href);
      return { say: cmd.href === "/" && !me ? "" : cmd.say };
    }

    if (typeInBox(text, true, true)) return { say: location.pathname.endsWith("/submit") ? "Got it. Say submit it when you're ready." : "" };
    const quick = quickCommand(text);
    const link = findByName(text, true);
    // "Send the work" is also the name of the link that leads to the page where you add it.
    if (quick && !(quick.action === "submit_work" && link instanceof HTMLAnchorElement)) return (quick.action === "new_deal" ? typeInBox(text, true) : untype(), null);
    if (link) return (untype(), { say: await press(link) });
    if (typeInBox(text, true)) return { say: "" };
    const near = location.pathname === "/new/deal" ? null : findByName(text);
    if (near) return { say: await press(near) };
    // A PIN said at the wrong moment is never sent anywhere. Digits alone from someone who isn't signed in could be one.
    if (saysPin(text) || (!me && onlyDigits(text))) return { say: me ? "Please keep your PIN to yourself. You're already signed in." : "Say sign me in first. Then I'll ask for your number and your PIN." };
    return null;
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
      // On a page with the sign-in form, that is what they are here for.
      if (awake && !first && !keep && live.current && signInForm.current && !account.current.me) {
        const line = signing.current ? questionOf(signing.current) : await startSignIn(null);
        setReply({ kind: "say", say: line });
        await talk(line);
      }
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
          const unanswered = card ? "Yes or no?" : signing.current && signInForm.current ? questionOf(signing.current) : "";
          if (unanswered && ++misses === 1) {
            await talk(unanswered);
            continue;
          }
          misses = 0;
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
          setSigning(null);
          card = undefined;
          question = null;
          said = null;
          awake = false;
          continue;
        }
        go("thinking");
        const here = "text" in said ? await onPage(said.text, !!card) : null;
        if (me.signal.aborted) break;
        if (here) {
          if (!card) setReply({ kind: "say", say: here.say });
          said = null;
          misses = 0;
          awake = true;
          await talk(here.say);
          said = here.next ?? null;
          continue;
        }

        ownAction.busy = true;
        // These take a moment, so answer straight away.
        const agreed = "answer" in said ? said.answer === "yes" : "text" in said && yesOrNo(said.text) === "yes";
        const now: Record<string, string> = { submit_work: "Okay, checking it now.", hold_money: "Okay.", pay_part: "Okay, paying now." };
        if (card && agreed && now[card.action]) void speak(now[card.action], nextStep());
        const asked = "text" in said ? said.text : "";
        let r = await ask(said, card, question).finally(endOwnAction); // the page on screen reloads its data too
        if (me.signal.aborted) break;
        said = null;
        if (r.signIn && live.current) {
          askedFor.current = asked; // carried on with once they are in
          r = { ...r, goto: undefined, say: await startSignIn(null, r.say) };
        } else if (!asked && r.kind === "say" && r.heard && pageCommand(r.heard)) {
          // It was a recording, so only now do we know it was about the page.
          r = { kind: "say", heard: r.heard, say: (await onPage(r.heard, false))?.say ?? "" };
        }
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
        if (r.leave) {
          closeMic();
          go("off");
          return location.assign(r.leave);
        }
        awake = true;
      }
    } catch (e) {
      if (me.signal.aborted) return;
      if (e instanceof NoLiveSpeech) {
        live.current = false; // use recordings and the AI instead
        setWakes(false);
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

  useEffect(() => setWakes(canHearLive()), []);
  const tapRef = useRef(tapMic);
  tapRef.current = tapMic;
  useEffect(() => {
    const start = () => void ((phaseRef.current === "off" || phaseRef.current === "asleep") && tapRef.current());
    addEventListener("proviso:speak", start); // the button on the sign-in form
    return () => removeEventListener("proviso:speak", start);
  }, []);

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
    signing.current = null;
    setSecret(false);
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
    setSigning(null);
    setOpen(false);
    setReply(null);
    setError("");
    if (phaseRef.current !== "off" && phaseRef.current !== "asleep") void run(false);
  };
  const show = () => setOpen(true);
  const heard = words || reply?.heard || "";
  return useMemo(
    () => ({ phase, open, reply, heard, error, noSound, secret, wakes, tapMic, tapAnswer, turnOff, useSample, hide, show }),
    [phase, open, reply, heard, error, noSound, secret, wakes], // eslint-disable-line
  );
}
