"use client";

import { useEffect, useState } from "react";
import type { Work } from "@/lib/types";
import { Button, ErrorNote } from "./ui";

export function SubmitBox({ onDraft, onSubmit, readPhoto }: { onDraft: (work: Work) => void; onSubmit: (work: Work) => void; readPhoto: (file: File) => Promise<string> }) {
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState("");
  const [problem, setProblem] = useState("");
  // Shared with the voice button, so "submit this" knows what "this" is.
  useEffect(() => {
    onDraft(photo ? { photo, note } : { link, note });
  }, [link, note, photo]); // eslint-disable-line
  const field = "min-h-11 w-full rounded-lg border border-line bg-bg px-3 py-2";
  return (
    <form
      className="space-y-3 border-t border-line pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(photo ? { photo, note } : { link, note });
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
        <span className="mb-1 block font-medium">Or a photo of it</span>
        <input
          type="file"
          accept="image/*"
          className={field}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setProblem("");
            try {
              setPhoto(file ? await readPhoto(file) : "");
            } catch (err) {
              setPhoto("");
              setProblem((err as Error).message);
            }
          }}
        />
      </label>
      <ErrorNote>{problem}</ErrorNote>
      {photo && <img src={photo} alt="The photo you chose" className="max-h-48 rounded-lg" />}
      <label className="block">
        <span className="mb-1 block font-medium">Note (optional)</span>
        <input className={field} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <Button type="submit" disabled={!link.trim() && !photo}>
        Submit work
      </Button>
    </form>
  );
}
