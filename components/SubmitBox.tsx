"use client";

import { useEffect, useState } from "react";
import { workDrafts } from "@/lib/drafts";
import type { Work } from "@/lib/types";
import { PhotoPicker } from "./PhotoPicker";
import { Button } from "./ui";

/** Add a photo or a link, then send it. What is added is kept if you leave the page and come back. */
export function SubmitBox({ partId, samples, onSubmit }: { partId: string; samples: boolean; onSubmit: (work: Work) => void }) {
  const [start] = useState(() => workDrafts.get(partId));
  const [link, setLink] = useState(start?.link ?? "");
  const [note, setNote] = useState(start?.note ?? "");
  const [photo, setPhoto] = useState(start?.photo ?? "");
  const work: Work = photo ? { photo, note } : { link, note };
  // Shared with the voice button, so "submit this" knows what "this" is.
  useEffect(() => {
    workDrafts.set(partId, photo ? { photo, note } : { link, note });
  }, [partId, link, note, photo]);
  const field = "min-h-11 w-full rounded-xl border border-line bg-surface px-3 py-2";
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(work);
      }}
    >
      <section className="space-y-2">
        <h2 className="font-medium">A photo of the work</h2>
        <PhotoPicker photo={photo} onPhoto={setPhoto} />
      </section>
      {!photo && (
        <section className="space-y-2">
          <label className="block">
            <span className="mb-1 block font-medium">Or a link to it</span>
            <input className={field} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" inputMode="url" autoCapitalize="none" autoCorrect="off" />
          </label>
          {samples && (
            <div className="flex flex-wrap gap-2">
              <Button type="button" quiet onClick={() => setLink("/demo-site/1")}>
                Sample page 1: no order form
              </Button>
              <Button type="button" quiet onClick={() => setLink("/demo-site/2")}>
                Sample page 2: with order form
              </Button>
            </div>
          )}
        </section>
      )}
      <label className="block">
        <span className="mb-1 block font-medium">Note (optional)</span>
        <input className={field} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <Button type="submit" disabled={!link.trim() && !photo} className="w-full sm:w-auto">
        Send it to be checked
      </Button>
    </form>
  );
}
