"use client";

import { afterWakeWord } from "./phrases";

// The browser's own live speech recognition. It gives words while the person is still talking, and can wait for the wake words.

type Result = { isFinal: boolean; length: number; [i: number]: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onaudiostart: (() => void) | null;
};
const maker = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canHearLive = () => typeof window !== "undefined" && window.isSecureContext && !!maker();

/** Live recognition isn't working in this browser or on this internet connection. */
export class NoLiveSpeech extends Error {}

type Options = {
  stop: AbortSignal;
  onWords: (text: string) => void;
  /** The mic is really open now. Words said before this are lost, so only now is the person told to speak. */
  onReady?: () => void;
  /** Picks the best of the browser's guesses for one stretch of speech. */
  choose?: (guesses: string[]) => string;
  /** How long to wait after the last word, depending on what was said so far and whether the browser is sure of it. */
  endMs: (text: string, sure: boolean) => number;
  /** Give up if nobody has spoken by then. Left out when waiting for the wake words. */
  startMs?: number;
};

/** Resolves with what was said (or, for the wake words, what came after them), or null if stopped or silent. */
export function hearLive({ stop, onWords, onReady, choose = (g) => g[0], endMs, startMs }: Options): Promise<string | null> {
  const waking = startMs === undefined;
  return new Promise((resolve, reject) => {
    let ear: Recognition | null = null;
    let before = ""; // words from an earlier session, when the browser restarts itself in the middle
    let words = "";
    let done = false;
    let opened = false;
    let woken = !waking;
    let mustWake = waking; // for the session going on now
    let failures = 0;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let again: ReturnType<typeof setTimeout> | undefined;

    const finish = (value: string | null, error?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(quiet);
      clearTimeout(again);
      stop.removeEventListener("abort", onStop);
      if (ear) {
        ear.onresult = ear.onerror = ear.onend = ear.onaudiostart = null;
        ear.abort();
      }
      if (error) reject(error);
      else resolve(value);
    };
    const onStop = () => finish(waking ? null : words || null);

    const start = () => {
      if (done) return;
      ear = new (maker()!)();
      ear.lang = "en-IN";
      ear.continuous = true;
      ear.interimResults = true;
      ear.maxAlternatives = 4;
      ear.onaudiostart = () => {
        if (!opened) onReady?.();
        opened = true;
        if (!waking && !words) {
          clearTimeout(quiet);
          quiet = setTimeout(() => finish(null), startMs);
        }
      };
      ear.onresult = (e) => {
        failures = 0;
        const all = Array.from(e.results, (r) => {
          const guesses = Array.from({ length: r.length }, (_, i) => r[i].transcript);
          return (mustWake && guesses.find((g) => afterWakeWord(g) !== null)) || (r.isFinal ? choose(guesses) : guesses[0]);
        }).join(" ");
        const sure = e.results[e.results.length - 1]?.isFinal ?? false;
        const said = mustWake ? afterWakeWord(all) : `${before} ${all}`.replace(/\s+/g, " ").trim();
        if (said === null || (!mustWake && !said)) return;
        woken = true;
        words = said;
        onWords(words);
        clearTimeout(quiet);
        // After the wake words alone, keep this same session open, so the next words are not lost while another one starts.
        quiet = setTimeout(() => finish(words), words ? endMs(words, sure) : 7000);
      };
      ear.onerror = ({ error }) => {
        if (error === "not-allowed") finish(null, new Error("The mic is blocked. Please allow it in your browser's site settings, then try again."));
        else if (error === "audio-capture") finish(null, new Error("We couldn't find a mic on this device."));
        else if (error === "service-not-allowed" || error === "language-not-supported") finish(null, new NoLiveSpeech());
        else if (error === "network" && ++failures >= 3) finish(null, new NoLiveSpeech());
      };
      ear.onend = () => {
        mustWake = !woken;
        before = words;
        if (!done) again = setTimeout(start, failures ? 800 * failures : 150); // browsers stop by themselves every so often
      };
      try {
        ear.start();
      } catch {
        again = setTimeout(start, 500);
      }
    };

    if (stop.aborted) return resolve(null);
    stop.addEventListener("abort", onStop);
    if (!waking) quiet = setTimeout(() => finish(null), startMs + 4000); // starts again once the mic is open
    start();
  });
}
