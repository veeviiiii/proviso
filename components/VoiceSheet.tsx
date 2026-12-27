import type { VoicePhase } from "@/lib/useVoice";
import { Button, ErrorNote, Icon } from "./ui";

const PHASE: Record<VoicePhase, string> = { off: "Tap to speak", asleep: "Say “Hey Proviso”", opening: "One second…", listening: "Speak now", thinking: "Working on it…", speaking: "Tap to skip" };

/** Always on screen, so people know they can use the app without their hands. It only promises what works right now:
 *  browsers need one tap before they let a page listen. */
export function MicButton({ phase, solo, wakes, onClick }: { phase: VoicePhase; solo: boolean; wakes: boolean; onClick: () => void }) {
  const awake = phase === "asleep";
  const name = <span className="whitespace-nowrap">“Hey Proviso”</span>;
  return (
    <button type="button" onClick={onClick} data-solo={solo || undefined} data-awake={awake || undefined} className="mic press">
      <i>
        <Icon name="mic" />
      </i>
      <span>
        <b>{awake ? <>Say {name}</> : wakes ? <>Tap, then say {name}</> : "Tap, then talk"}</b> <small>to work hands-free</small>
      </span>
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
  secret: boolean;
  signedOut: boolean;
  sample: boolean;
  solo: boolean;
  onMic: () => void;
  onAnswer: (answer: "yes" | "no") => void;
  onSample: () => void;
  onHide: () => void;
  onOff: () => void;
};

/** A small panel above the mic, so the page stays in view. */
export function VoiceSheet({ phase, heard, say, card, error, noSound, secret, signedOut, sample, solo, onMic, onAnswer, onSample, onHide, onOff }: Props) {
  const quiet = phase === "off" || phase === "asleep";
  return (
    <section aria-label="Voice" data-solo={solo || undefined} className="voice space-y-2 rounded-2xl border border-line bg-surface p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onMic}
          disabled={phase === "thinking" || phase === "opening"}
          className={`flex min-h-11 flex-1 items-center gap-2 rounded-full px-3 font-medium ${phase === "listening" ? "bg-primary text-white" : "border border-line"}`}
        >
          {phase === "listening" ? (
            <span className="hearing" aria-hidden>
              {[3, 1, 0, 2, 4].map((n) => (
                <i key={n} style={{ "--n": n } as React.CSSProperties} />
              ))}
            </span>
          ) : (
            <Icon name="mic" />
          )}
          {PHASE[phase]}
        </button>
        <button type="button" onClick={onHide} aria-label="Close" className="press grid size-11 shrink-0 place-items-center rounded-full border border-line">
          <Icon name="close" />
        </button>
      </div>
      <div role="status" className="space-y-1">
        {heard && <p className={phase === "listening" ? "text-lg leading-snug" : "text-sm text-muted"}>{secret ? heard : `“${heard}”`}</p>}
        {say && <p className="font-semibold">{say}</p>}
        {!say && !heard && !error && (
          <p className="text-sm text-muted">{signedOut ? "Try “Register me”, “Sign me in”, “Try a sample deal” or “How does it work?”" : "Try “Pay Akshat 500 when he sends the poster”, “What’s next?” or “Open history”"}</p>
        )}
        {secret && <p className="text-sm text-muted">People nearby can hear your PIN. You can type it instead.</p>}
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
