"use client";

import { useEffect, useRef, useState } from "react";
import { signInForm } from "@/lib/drafts";
import { canHearLive } from "@/lib/ear";
import type { Talk } from "@/lib/signin-talk";
import { Button, ErrorNote, Icon } from "./ui";

export function AccountForm({ title, onSend }: { title: string; onSend: (body: object) => Promise<void> }) {
  const [isNew, setIsNew] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState<Talk["step"]>("which"); // the box voice is asking about
  const [canSpeak, setCanSpeak] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const field = (steps: string) => `min-h-11 w-full rounded-xl border border-line bg-bg px-3 py-2 ${steps.includes(now) ? "outline-2 outline-held" : ""}`;

  useEffect(() => setCanSpeak(canHearLive()), []);
  // On a phone the voice panel covers the lower half, so bring the box it is asking about up into view.
  useEffect(() => {
    if (now !== "which" && innerWidth < 1024) form.current?.querySelector(`[data-for~=${now}]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [now]);
  // Voice fills in this same form, so you can see what it heard.
  useEffect(() => {
    signInForm.current = {
      fill(v) {
        if (v.isNew !== undefined) setIsNew(v.isNew);
        if (v.name !== undefined) setName(v.name);
        if (v.phone !== undefined) setPhone(v.phone);
        if (v.pin !== undefined) setPin(v.pin);
        if (v.step !== undefined) setNow(v.step);
        setError("");
      },
      send: ({ isNew, name, phone, pin }) => onSend({ action: isNew ? "register" : "signin", name, phone, pin }),
    };
    return () => void (signInForm.current = null);
  }, [onSend]);

  return (
    <form
      ref={form}
      className="space-y-3 rounded-2xl border border-line bg-surface p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await onSend({ action: isNew ? "register" : "signin", name, phone, pin });
        } catch (err) {
          setError((err as Error).message);
        }
        setBusy(false);
      }}
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      {canSpeak && (
        <Button type="button" quiet onClick={() => dispatchEvent(new Event("proviso:speak"))}>
          <Icon name="mic" /> Speak instead of typing
        </Button>
      )}
      {isNew && (
        <label className="block" data-for="name">
          <span className="mb-1 block font-medium">Your name</span>
          <input className={field("name")} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} />
        </label>
      )}
      <label className="block" data-for="phone">
        <span className="mb-1 block font-medium">Mobile number</span>
        <input className={field("phone")} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel" required />
      </label>
      <label className="block" data-for="pin again">
        <span className="mb-1 block font-medium">{isNew ? "Choose a 6-digit PIN" : "6-digit PIN"}</span>
        <input
          className={field("pin again")}
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          type="password"
          inputMode="numeric"
          pattern="[0-9]{6}"
          title="6 digits"
          maxLength={6}
          autoComplete={isNew ? "new-password" : "current-password"}
          required
        />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? "One moment…" : isNew ? "Register" : "Sign in"}
        </Button>
        <Button type="button" quiet onClick={() => (setIsNew(!isNew), setError(""))}>
          {isNew ? "I already have an account" : "I'm new here"}
        </Button>
      </div>
    </form>
  );
}
