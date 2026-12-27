"use client";

import { MicButton, VoiceSheet } from "@/components/VoiceSheet";
import { useVoice } from "@/lib/useVoice";

/** The mic button and its sheet, on every page. */
export function Voice({ sample }: { sample: boolean }) {
  const v = useVoice();
  if (!v.open) return <MicButton onClick={sample ? v.show : v.talk} />;
  return (
    <VoiceSheet
      phase={v.phase}
      heard={v.reply?.heard}
      say={v.reply?.say}
      card={v.reply?.card}
      text={v.text}
      error={v.error}
      sample={sample}
      onTalk={v.talk}
      onTap={v.tap}
      onEdit={v.edit}
      onSample={v.useSample}
      onClose={v.close}
    />
  );
}
