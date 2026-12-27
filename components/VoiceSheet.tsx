import type { VoicePhase } from "@/lib/useVoice";
import { Button, ErrorNote } from "./ui";

const PHASE: Record<VoicePhase, string> = { off: "", asleep: "Say “Hey Proviso”", listening: "Listening. Speak now", thinking: "One moment…", speaking: "Speaking. Tap to skip" };

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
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
      {phase === "asleep" ? <span className="pr-1 font-medium">{PHASE.asleep}</span> : <span className="pr-1 font-medium">Turn on voice</span>}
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

/** The conversation, kept low on the screen so the page behind it stays visible. */
export function VoiceSheet({ phase, heard, say, card, error, noSound, sample, onMic, onAnswer, onSample, onHide, onOff }: Props) {
  const quiet = phase === "off" || phase === "asleep";
  return (
    <section
      aria-label="Voice"
      className="fixed inset-x-0 bottom-0 mx-auto max-h-[60dvh] max-w-3xl space-y-3 overflow-y-auto rounded-t-xl border border-held bg-surface p-4 pr-[calc(1rem+env(safe-area-inset-right))] pb-[calc(1rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))]"
    >
      <div role="status" className="space-y-1">
        {heard && <p className="text-muted">You: “{heard}”</p>}
        {say && <p className="text-lg font-semibold">{say}</p>}
        {!say && !heard && !error && <p className="text-muted">Try “Pay Akshat 500 when he sends the poster”, “What’s next?” or “Hold the money”.</p>}
      </div>
      {noSound && <p className="text-error">Your browser didn’t play my voice. Tap this page once, and check the volume.</p>}
      <ErrorNote>{error}</ErrorNote>
      {card && (
        <div className="flex flex-wrap gap-3">
          <Button disabled={phase === "thinking"} onClick={() => onAnswer("yes")}>
            Yes
          </Button>
          <Button quiet disabled={phase === "thinking"} onClick={() => onAnswer("no")}>
            No
          </Button>
        </div>
      )}
      <button
        type="button"
        onClick={onMic}
        disabled={phase === "thinking"}
        className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-lg px-4 font-medium ${phase === "listening" ? "bg-held text-bg" : "border border-line"}`}
      >
        <MicIcon />
        {phase === "off" ? "Tap and speak" : PHASE[phase]}
      </button>
      <div className="flex flex-wrap gap-3">
        <Button quiet onClick={onHide}>
          Close
        </Button>
        {phase !== "off" && (
          <Button quiet onClick={onOff}>
            Turn voice off
          </Button>
        )}
        {sample && quiet && (
          <Button quiet onClick={onSample}>
            Use a sample sentence
          </Button>
        )}
      </div>
      <p className="text-xs text-muted">While voice is on, your browser’s maker (Google or Microsoft) turns your speech into text. It stops when you leave this tab.</p>
    </section>
  );
}
