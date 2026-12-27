"use client";

import { useEffect, useRef, useState } from "react";
import { shrinkPhoto, shrinkVideoFrame } from "@/lib/browser";
import { camera } from "@/lib/drafts";
import { Button, ErrorNote } from "./ui";

/** Choose a photo already on the phone, or take one here. The camera can also be used by voice. */
export function PhotoPicker({ photo, onPhoto }: { photo: string; onPhoto: (photo: string) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [canOpen, setCanOpen] = useState(false); // browsers only allow a live camera on https or localhost
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const picked = useRef(onPhoto);
  useEffect(() => {
    picked.current = onPhoto;
  });

  const close = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setOpen(false);
  };

  useEffect(() => {
    setCanOpen(!!navigator.mediaDevices?.getUserMedia);
    let gone = false;
    const hands = {
      isOpen: () => !!stream.current,
      open: async () => {
        if (stream.current) return;
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("The camera can't be opened by voice on this address. Tap Take a photo instead.");
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } } }).catch((e) => {
          throw new Error(e?.name === "NotAllowedError" ? "The camera is blocked. Please allow it in your browser, or choose a photo instead." : "We couldn't open a camera. Please choose a photo instead.");
        });
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        setError("");
        setOpen(true);
        for (let i = 0; i < 30 && !video.current; i++) await new Promise((r) => setTimeout(r, 50));
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
      },
      take: async () => {
        if (!video.current?.videoWidth) throw new Error("The camera isn't ready yet. Try again in a second.");
        picked.current(shrinkVideoFrame(video.current));
        close();
      },
    };
    camera.current = hands;
    return () => {
      gone = true;
      if (camera.current === hands) camera.current = null;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  const byHand = (what: "open" | "take") => camera.current?.[what]().catch((e: Error) => setError(e.message));
  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      onPhoto(await shrinkPhoto(file));
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }
  const pick = "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-line px-4 py-2 font-medium focus-within:outline-2 focus-within:outline-held";

  return (
    <div className="space-y-3">
      {open ? (
        <div className="space-y-3">
          <video ref={video} playsInline muted className="max-h-[55dvh] w-full rounded-lg bg-bg" />
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={() => byHand("take")}>
              Take the photo
            </Button>
            <Button type="button" quiet onClick={close}>
              Close the camera
            </Button>
          </div>
        </div>
      ) : (
        <>
          {photo && <img src={photo} alt="The photo you chose" className="max-h-72 rounded-lg" />}
          <div className="flex flex-wrap gap-3">
            <label className={pick}>
              {busy ? "Opening the photo…" : photo ? "Choose a different photo" : "Choose a photo"}
              <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={choose} />
            </label>
            {canOpen ? (
              <Button type="button" quiet onClick={() => byHand("open")}>
                Take a photo
              </Button>
            ) : (
              <label className={pick}>
                Take a photo
                <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={choose} />
              </label>
            )}
            {photo && (
              <Button type="button" quiet onClick={() => onPhoto("")}>
                Remove
              </Button>
            )}
          </div>
        </>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
