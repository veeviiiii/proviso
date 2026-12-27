"use client";

import { useMemo, useRef, useState } from "react";
import { renderSVG } from "uqr";
import { Button } from "./ui";

/** The code and link the other person opens to answer the deal. */
export function InviteCard({ url, name }: { url: string; name: string }) {
  const svg = useMemo(() => `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(url))}`, [url]);
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    input.current?.select();
    // The clipboard API is missing on plain http addresses, so fall back to the older way.
    if (navigator.clipboard) await navigator.clipboard.writeText(url).catch(() => document.execCommand("copy"));
    else document.execCommand("copy");
    setCopied(true);
  }

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-lg font-semibold">Let {name} scan this</h2>
      <img src={svg} alt={`Code for ${name} to scan`} className="w-52 rounded-lg bg-white p-2" />
      <p className="text-muted">Or send them the link. It works for one person, once.</p>
      <div className="flex flex-wrap gap-2">
        <input ref={input} readOnly value={url} aria-label="Invite link" className="min-h-11 min-w-0 flex-1 basis-48 rounded-xl border border-line bg-bg px-3" />
        <Button quiet onClick={copy}>
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </section>
  );
}
