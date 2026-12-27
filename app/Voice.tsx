"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MicButton, VoiceSheet } from "@/components/VoiceSheet";
import { useAccount } from "@/lib/useAccount";
import { useVoice } from "@/lib/useVoice";

/** The mic button and its sheet, on every page. */
export function Voice({ sample }: { sample: boolean }) {
  const v = useVoice();
  const signedOut = !useAccount().info.me;
  const solo = usePathname() === "/" && signedOut; // the front page keeps the mic in its top bar
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(solo ? document.getElementById("mic-slot") : null), [solo]);
  if (!v.open) {
    const mic = <MicButton phase={v.phase} solo={solo} onClick={v.tapMic} />;
    return solo ? slot && createPortal(mic, slot) : mic;
  }
  return (
    <VoiceSheet
      phase={v.phase}
      heard={v.heard}
      say={v.reply?.say}
      card={v.reply?.card}
      error={v.error}
      noSound={v.noSound}
      sample={sample}
      solo={solo}
      onMic={v.tapMic}
      onAnswer={v.tapAnswer}
      onSample={v.useSample}
      onHide={v.hide}
      onOff={v.turnOff}
    />
  );
}
