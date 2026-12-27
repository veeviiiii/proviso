"use client";

import { usePathname } from "next/navigation";
import { MicButton, VoiceSheet } from "@/components/VoiceSheet";
import { useAccount } from "@/lib/useAccount";
import { useVoice } from "@/lib/useVoice";

/** The mic button, which always says how to use the app without hands, and the panel it opens. On every page. */
export function Voice({ sample }: { sample: boolean }) {
  const v = useVoice();
  const signedOut = !useAccount().info.me;
  const solo = usePathname() === "/" && signedOut; // the front page has no sidebar or phone bar to hold it
  if (!v.open) return <MicButton phase={v.phase} solo={solo} wakes={v.wakes} onClick={v.tapMic} />;
  return (
    <VoiceSheet
      phase={v.phase}
      heard={v.heard}
      say={v.reply?.say}
      card={v.reply?.card}
      error={v.error}
      noSound={v.noSound}
      secret={v.secret}
      signedOut={signedOut}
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
