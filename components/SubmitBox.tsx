"use client";

import { useState } from "react";
import { Button } from "./ui";

export function SubmitBox({ onSubmit }: { onSubmit: (link: string, note: string) => void }) {
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const field = "min-h-11 w-full rounded-lg border border-line bg-bg px-3 py-2";
  return (
    <form
      className="space-y-3 border-t border-line pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(link, note);
      }}
    >
      <label className="block">
        <span className="mb-1 block font-medium">Link to the finished work</span>
        <input className={field} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" autoCapitalize="none" autoCorrect="off" />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" quiet onClick={() => setLink("/demo-site/1")}>
          Sample page 1: no order form
        </Button>
        <Button type="button" quiet onClick={() => setLink("/demo-site/2")}>
          Sample page 2: with order form
        </Button>
      </div>
      <label className="block">
        <span className="mb-1 block font-medium">Note (optional)</span>
        <input className={field} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <Button type="submit" disabled={!link.trim()}>
        Submit work
      </Button>
    </form>
  );
}
