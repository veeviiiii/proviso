"use client";

import { useEffect, useRef } from "react";

const TAPPABLE = "a,button:not(:disabled),label:has(input),summary,select,[role=button]";
const TYPING = "input:not([type=file]):not([type=checkbox]),textarea";

/** The app's own pointer on computers, and a small burst wherever you tap something. */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const bursts = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const d = dot.current!;
    const r = ring.current!;
    const root = document.documentElement;
    let x = -99;
    let y = -99;
    let rx = -99;
    let ry = -99;
    let frame = 0;
    const follow = () => {
      rx += (x - rx) * 0.24;
      ry += (y - ry) * 0.24;
      r.style.transform = `translate3d(${rx}px,${ry}px,0)`;
      frame = Math.abs(x - rx) + Math.abs(y - ry) > 0.2 ? requestAnimationFrame(follow) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (x === -99) {
        [rx, ry] = [e.clientX, e.clientY];
        root.classList.add("has-cur"); // the normal pointer is hidden only once ours is on screen
        d.hidden = r.hidden = false;
      }
      [x, y] = [e.clientX, e.clientY];
      d.style.transform = `translate3d(${x}px,${y}px,0)`;
      const on = e.target as Element;
      const typing = !!on.closest?.(TYPING);
      r.classList.toggle("on", !typing && !!on.closest?.(TAPPABLE));
      for (const el of [d, r]) el.classList.toggle("text", typing);
      frame ||= requestAnimationFrame(follow);
    };
    const down = (e: PointerEvent) => {
      r.classList.add("down");
      if (!(e.target as Element).closest?.(TAPPABLE)) return;
      const b = document.createElement("div");
      b.className = "cur-burst";
      b.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      for (let i = 0; i < 12; i++) b.appendChild(document.createElement("i")).style.setProperty("--a", `${i * 30}deg`);
      bursts.current!.append(b);
      setTimeout(() => b.remove(), 520);
    };
    const up = () => r.classList.remove("down");
    const out = (e: PointerEvent | MouseEvent) => [d, r].forEach((el) => el.classList.toggle("out", e.type === "mouseleave"));
    if (mouse) {
      addEventListener("pointermove", move, { passive: true });
      root.addEventListener("mouseleave", out);
      root.addEventListener("mouseenter", out);
    }
    addEventListener("pointerdown", down, { passive: true });
    addEventListener("pointerup", up, { passive: true });
    addEventListener("pointercancel", up, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      root.classList.remove("has-cur");
      removeEventListener("pointermove", move);
      root.removeEventListener("mouseleave", out);
      root.removeEventListener("mouseenter", out);
      removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
  }, []);
  return (
    <div aria-hidden>
      <div ref={bursts} />
      <div ref={ring} className="cur-ring" hidden>
        <svg viewBox="0 0 38 38">
          <circle cx="19" cy="19" r="16" />
        </svg>
      </div>
      <div ref={dot} className="cur" hidden />
    </div>
  );
}
