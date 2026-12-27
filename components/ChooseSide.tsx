import type { Side } from "@/lib/types";
import { Button } from "./ui";

export function ChooseSide({ payer, worker, busy, onChoose }: { payer: string; worker: string; busy: boolean; onChoose: (side: Side) => void }) {
  return (
    <section className="space-y-3 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-lg font-semibold">Which one are you?</h2>
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} onClick={() => onChoose("payer")}>
          I’m {payer}, I pay
        </Button>
        <Button disabled={busy} onClick={() => onChoose("worker")}>
          I’m {worker}, I do the work
        </Button>
      </div>
    </section>
  );
}
