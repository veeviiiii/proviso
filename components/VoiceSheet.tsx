import { Button, ErrorNote } from "./ui";

export function MicButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Speak to Proviso"
      className="fixed right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))] flex size-14 items-center justify-center rounded-full border border-held bg-primary text-white"
    >
      <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
    </button>
  );
}

type Props = {
  phase: "idle" | "listening" | "thinking" | "speaking";
  heard?: string;
  say?: string;
  card?: { action: string; text: string };
  text: string;
  error: string;
  sample: boolean;
  onTalk: () => void;
  onTap: (answer: "yes" | "no") => void;
  onEdit: (text: string) => void;
  onSample: () => void;
  onClose: () => void;
};

const PHASE = { idle: "", listening: "Listening…", thinking: "One moment…", speaking: "Speaking…" };

export function VoiceSheet({ phase, heard, say, card, text, error, sample, onTalk, onTap, onEdit, onSample, onClose }: Props) {
  const newDeal = card?.action === "new_deal";
  return (
    <section
      aria-label="Voice"
      className="fixed inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-3xl space-y-4 overflow-y-auto rounded-t-xl border border-line bg-surface p-4 pr-[calc(1rem+env(safe-area-inset-right))] pb-[calc(1rem+env(safe-area-inset-bottom))] pl-[calc(1rem+env(safe-area-inset-left))]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Speak to Proviso</h2>
        <Button quiet onClick={onClose}>
          Close
        </Button>
      </div>

      {!say && !error && phase === "idle" && (
        <p className="text-muted">Try “Pay Akshat 6,000 when he sends the poster”, “What is still missing?” or “Hold the money”.</p>
      )}
      {heard && !newDeal && <p className="text-muted">You said: “{heard}”</p>}

      {newDeal && (
        <label className="block">
          <span className="mb-1 block font-medium">Your deal, in your words. Fix anything that’s wrong.</span>
          <textarea value={text} onChange={(e) => onEdit(e.target.value)} rows={3} className="w-full rounded-lg border border-line bg-bg p-3" />
        </label>
      )}
      <div role="status" className="space-y-2">
        {card && !newDeal && <p className="text-xl font-semibold">{card.text}</p>}
        {say && (!card || newDeal || !say.startsWith(card.text)) && <p className="font-medium">{say}</p>}
        {phase !== "idle" && <p className="font-medium text-held">{PHASE[phase]}</p>}
      </div>
      <ErrorNote>{error}</ErrorNote>

      {card && (
        <div className="flex flex-wrap gap-3">
          <Button disabled={phase === "thinking" || (newDeal && !text.trim())} onClick={() => onTap("yes")}>
            {newDeal ? "Yes, make it run" : "Yes, do it"}
          </Button>
          <Button quiet disabled={phase === "thinking"} onClick={() => onTap("no")}>
            No
          </Button>
        </div>
      )}
      {sample ? (
        <div className="space-y-2">
          <p className="text-muted">Speaking needs the AI key. Until then you can use a sample sentence.</p>
          <Button quiet disabled={phase !== "idle"} onClick={onSample}>
            Use the sample sentence
          </Button>
        </div>
      ) : (
        <Button className="w-full" quiet={!!card} disabled={phase === "thinking"} onClick={onTalk}>
          {phase === "listening" ? "Done speaking" : "Tap and speak"}
        </Button>
      )}
    </section>
  );
}
