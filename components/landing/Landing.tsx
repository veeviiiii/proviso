"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { DealSummary } from "@/lib/types";
import { DealList } from "../DealList";
import { ThemeButton } from "../ThemeButton";
import { Icon, LinkButton, Mark } from "../ui";
import { MoneyPicker } from "./MoneyPicker";

const STEPS = [
  { until: 0.23, name: "Both agree", text: "Akshat gets the deal on his phone and says yes. One side alone can’t start it." },
  { until: 0.45, name: "The money is held", text: "₹500 is set aside on your card. Akshat can see it’s there, but it isn’t his yet." },
  { until: 0.72, name: "The work is checked", text: "AI compares what he sent with what you agreed. If it isn’t sure, you decide." },
  { until: 1.01, name: "It pays itself", text: "The stub tears off and Akshat gets his ₹500. Nobody had to ask." },
];
const WORDS = ["Pay", "Akshat", "500", "when he sends", "the poster"];
const NOTES = ["", "who", "how much", "the proviso: nothing is paid until this is true", ""];

/** The front page for people who aren't signed in. One 3D coin travels down it as you scroll. */
export function Landing({ sampleDeals }: { sampleDeals: DealSummary[] }) {
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const flip = useRef<() => void>(() => {});
  const [step, setStep] = useState(0);
  const [ending, setEnding] = useState(0);
  const [flat, setFlat] = useState(false); // no 3D in this browser

  useEffect(() => {
    const page = root.current!;
    let gone = false;
    let stop = () => {};
    let removeScroll = () => {};
    // The 3D part loads after the page, so the words are there first.
    import("../scene/stage")
      .then(async ({ raise, storyAt }) => {
        if (gone) return;
        const story = page.querySelector<HTMLElement>("#how")!;
        const follow = () => setStep(STEPS.findIndex((x) => storyAt(story) < x.until));
        follow();
        addEventListener("scroll", follow, { passive: true });
        removeScroll = () => removeEventListener("scroll", follow);
        const stage = await raise(page, box.current!, button.current!);
        if (gone) return stage.stop();
        flip.current = stage.flip;
        stop = stage.stop;
      })
      .catch((e) => {
        console.warn("3D isn't available in this browser.", e);
        if (!gone) setFlat(true);
      });

    const say = page.querySelector<HTMLElement>(".say-line")!;
    const read = () => {
      const { top, height } = say.getBoundingClientRect();
      say.style.setProperty("--read", String(Math.max(0, ((innerHeight * 0.9 - top) / (innerHeight * 0.4 + height)) * (WORDS.length + 1))));
    };
    read();
    addEventListener("scroll", read, { passive: true });
    const seen = new IntersectionObserver((all) => all.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), seen.unobserve(e.target))), { rootMargin: "0px 0px -12% 0px" });
    page.querySelectorAll(".rise").forEach((e) => seen.observe(e));
    return () => {
      gone = true;
      stop();
      removeScroll();
      removeEventListener("scroll", read);
      seen.disconnect();
    };
  }, []);

  return (
    <div ref={root} className="land" data-flat={flat || undefined}>
      <div ref={box} className="scene" aria-hidden />
      <button ref={button} type="button" className="coin" aria-label="Flip the coin" onClick={() => flip.current()} />
      <header className="topbar">
        <div>
          <Link href="/" className="wide inline-flex min-h-11 items-center gap-2 text-xl font-semibold">
            <Mark /> Proviso
          </Link>
          <nav aria-label="On this page" className="mr-auto ml-8 hidden gap-7 text-muted md:flex">
            <a href="#how">How it works</a>
            <a href="#money">Where the money is</a>
          </nav>
          <span id="mic-slot" className="max-md:ml-auto" />
          <ThemeButton />
          <LinkButton href="/signin" className="btn-strong!">
            Sign in
          </LinkButton>
        </div>
      </header>

      <div className="hero">
        <div className="arrive">
          <div>
            <h1 className="text-[clamp(2.5rem,5.6vw,5.1rem)] font-semibold">The money waits until the work is done</h1>
            <p className="mt-6 max-w-[25em] text-xl leading-snug text-muted">Agree a deal with someone. The amount is held on the card, the work gets checked, and only then is it paid.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/signin" className="px-6!">
                Start: register or sign in <Icon name="arrow" />
              </LinkButton>
              <LinkButton href="/sample" quiet>
                Try a sample deal first
              </LinkButton>
            </div>
          </div>
        </div>
        <div data-spot="hero" className="hero-coin" />
      </div>

      {sampleDeals.length > 0 && (
        <section className="wrap">
          <h2 className="mb-5 text-2xl font-semibold">Carry on where you left off</h2>
          <div className="max-w-2xl space-y-4">
            <DealList deals={sampleDeals.slice(0, 3)} />
          </div>
        </section>
      )}

      <section className="say wrap">
        <p className="say-line wide">
          {WORDS.map((word, i) => (
            <span key={word} className={i > 2 ? "if" : ""} data-noted={!!NOTES[i] || i === 4 || undefined} style={{ "--i": i } as React.CSSProperties}>
              {word}
              {NOTES[i] && <small>{NOTES[i]}</small>}
            </span>
          ))}
        </p>
        <div data-spot="say" className="say-coin" />
        <div className="say-more rise">
          <p>Say it out loud, type it, or upload the chat where you already agreed it.</p>
          <p>AI picks out these three things and asks if one is missing. You read it back before anything is held.</p>
        </div>
      </section>

      <section id="how" className="how">
        <div className="how-pin wrap">
          <h2 className="text-[clamp(1.7rem,3.6vw,3rem)] leading-tight font-semibold">One deal, start to end</h2>
          <div data-spot="ticket" className="how-ticket" role="img" aria-label="A paper ticket for one deal: pay Akshat 500 rupees when he sends the poster. It gets signed, funded, checked and torn off as you scroll." />
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.name} data-on={step === i} data-past={step >= i}>
                <h3>{s.name}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="money" data-ending={ending} className="money wrap">
        <h2 className="rise max-w-[13em] text-[clamp(1.8rem,4vw,3.2rem)] leading-tight font-semibold">Where ₹5,000 is, whatever happens</h2>
        <MoneyPicker ending={ending} onChoose={setEnding} />
      </section>

      <section className="last wrap">
        <div>
          <h2 className="rise text-[clamp(2.1rem,5vw,4.4rem)] leading-[1.06] font-semibold">Agree it once, and it pays itself</h2>
          <LinkButton href="/signin" className="mt-8 px-6!">
            Start a deal <Icon name="arrow" />
          </LinkButton>
        </div>
        <div data-spot="last" className="last-coin" />
      </section>
      <div className="wordmark" aria-hidden>
        Proviso
      </div>
    </div>
  );
}
