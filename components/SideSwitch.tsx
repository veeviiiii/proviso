import type { Side } from "@/lib/types";

export function SideSwitch({ payer, worker, value, onChange }: { payer: string; worker: string; value: Side; onChange: (s: Side) => void }) {
  const option = (side: Side, label: string) => (
    <button
      type="button"
      aria-pressed={value === side}
      onClick={() => onChange(side)}
      className={`min-h-11 flex-1 rounded-md px-3 font-medium ${value === side ? "bg-primary text-white" : "text-muted"}`}
    >
      {label}
    </button>
  );
  return (
    <div role="group" aria-label="View as" className="flex rounded-lg border border-line bg-surface p-1">
      {option("payer", `${payer} (pays)`)}
      {option("worker", `${worker} (works)`)}
    </div>
  );
}
