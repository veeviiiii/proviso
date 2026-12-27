"use client";

import { MicButton, VoiceSheet } from "@/components/VoiceSheet";
import { useVoice } from "@/lib/useVoice";

/** The mic button and its sheet, on every page. */
export function Voice({ sample }: { sample: boolean }) {
  const v = useVoice();
  if (!v.open) return <MicButton phase={v.phase} onClick={v.tapMic} />;
  return (
    <VoiceSheet
      phase={v.phase}
      heard={v.heard}
      say={v.reply?.say}
      card={v.reply?.card}
      error={v.error}
      noSound={v.noSound}
      sample={sample}
      onMic={v.tapMic}
      onAnswer={v.tapAnswer}
      onSample={v.useSample}
      onHide={v.hide}
      onOff={v.turnOff}
    />
  );
}
