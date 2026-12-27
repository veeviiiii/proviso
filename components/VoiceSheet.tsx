import type { VoicePhase } from "@/lib/useVoice";
import { Button, ErrorNote } from "./ui";

const PHASE: Record<VoicePhase, string> = { off: "Tap to speak", asleep: "Say “Hey Proviso”", opening: "One second…", listening: "Speak now", thinking: "Working on it…", speaking: "Tap to skip" };

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

const corner = "fixed right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))]";

export function MicButton({ phase, onClick }: { phase: VoicePhase; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Speak to Proviso" className={`${corner} flex min-h-14 min-w-14 items-center justify-center gap-2 rounded-full border border-held bg-primary px-3.5 text-white`}>
      <MicIcon />
      <span className="pr-1 font-medium">{phase === "asleep" ? PHASE.asleep : "Turn on voice"}</span>
    </button>
  );
}

type Props = {
  phase: VoicePhase;
  heard: string;
  say?: string;
  card?: { text: string };
  error: string;
  noSound: boolean;
  sample: boolean;
  onMic: () => void;
  onAnswer: (answer: "yes" | "no") => void;
  onSample: () => void;
  onHide: () => void;
  onOff: () => void;
};

/** A small floating panel in the bottom right corner, so the page stays in view. */
export function VoiceSheet({ phase, heard, say, card, error, noSound, sample, onMic, onAnswer, onSample, onHide, onOff }: Props) {
  const quiet = phase === "off" || phase === "asleep";
  return (
    <section aria-label="Voice" className={`${corner} max-h-[45dvh] w-72 max-w-[calc(100vw-2rem)] space-y-2 overflow-y-auto rounded-2xl border border-held bg-surface p-3 shadow-lg`}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onMic}
          disabled={phase === "thinking" || phase === "opening"}
          className={`flex min-h-11 flex-1 items-center gap-2 rounded-full px-3 font-medium ${phase === "listening" ? "bg-held text-bg" : "border border-line"}`}
        >
          <MicIcon />
          {PHASE[phase]}
        </button>
        <button type="button" onClick={onHide} aria-label="Close" className="size-11 shrink-0 rounded-full border border-line">
          ✕
        </button>
      </div>
      <div role="status" className="space-y-1">
        {heard && <p className="text-sm text-muted">“{heard}”</p>}
        {say && <p className="font-semibold">{say}</p>}
        {!say && !heard && !error && <p className="text-sm text-muted">Try “Pay Akshat 500 when he sends the poster” or “What’s next?”</p>}
      </div>
      {noSound && <p className="text-sm text-error">Your browser didn’t play my voice. Tap the page once, and check the volume.</p>}
      <ErrorNote>{error}</ErrorNote>
      {card && (
        <div className="flex gap-2">
          <Button className="flex-1" disabled={phase === "thinking"} onClick={() => onAnswer("yes")}>
            Yes
          </Button>
          <Button className="flex-1" quiet disabled={phase === "thinking"} onClick={() => onAnswer("no")}>
            No
          </Button>
        </div>
      )}
      {quiet && !card && (
        <div className="space-y-2">
          {sample && (
            <Button quiet onClick={onSample}>
              Use a sample sentence
            </Button>
          )}
          {phase === "asleep" && (
            <Button quiet onClick={onOff}>
              Turn voice off
            </Button>
          )}
          <p className="text-xs text-muted">While voice is on and this tab is open, Google or Microsoft (your browser’s maker) turns your speech into text.</p>
        </div>
      )}
    </section>
  );
}
