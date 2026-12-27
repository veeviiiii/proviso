"use client";

import { useState } from "react";
import { Button, ErrorNote } from "./ui";

export function AccountForm({ title, onSend }: { title: string; onSend: (body: object) => Promise<void> }) {
  const [isNew, setIsNew] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = "min-h-11 w-full rounded-xl border border-line bg-bg px-3 py-2";

  return (
    <form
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
      {isNew && (
        <label className="block">
          <span className="mb-1 block font-medium">Your name</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} />
        </label>
      )}
      <label className="block">
        <span className="mb-1 block font-medium">Mobile number</span>
        <input className={field} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel" required />
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">{isNew ? "Choose a 6-digit PIN" : "6-digit PIN"}</span>
        <input
          className={field}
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
