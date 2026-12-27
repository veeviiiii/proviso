"use client";

import { useState } from "react";
import { Button, ErrorNote } from "./ui";

export function PhoneForm({ label, button, start = "", onPhone }: { label: string; button: string; start?: string; onPhone: (phone: string) => Promise<void> | void }) {
  const [phone, setPhone] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const digits = phone.replace(/\D/g, "").replace(/^(0|91)(?=\d{10}$)/, "");
        if (!/^[6-9]\d{9}$/.test(digits)) return setError("Please enter a 10-digit mobile number.");
        setBusy(true);
        setError("");
        try {
          await onPhone(digits);
        } catch (err) {
          setError((err as Error).message);
        }
        setBusy(false);
      }}
    >
      <label className="block">
        <span className="mb-1 block font-medium">{label}</span>
        <input className="min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2 text-lg" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="off" placeholder="98765 43210" />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" disabled={busy || !phone.trim()} className="w-full sm:w-auto">
        {busy ? "One moment…" : button}
      </Button>
    </form>
  );
}
