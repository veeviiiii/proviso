import { formatPaise } from "@/lib/money";
import { SPLITS } from "../scene/splits";
import { Amount } from "../ui";

const COIN = 500_00;
const ENDINGS = [
  { name: "Work not in yet", says: "Stripe holds ₹5,000 on the payer’s card. Nobody can spend it, and nobody has been paid." },
  { name: "Done on time", says: "The work passed the check, so Stripe takes the full ₹5,000 from the hold and pays it." },
  { name: "Done, but late", says: "This deal says 20% off if it’s late. Stripe takes ₹4,000, and the other ₹1,000 is never charged." },
  { name: "Never done", says: "The hold ends after about a week. The payer’s card is never charged." },
];
const PLACES = ["Back with the payer", "Held by Stripe", "Paid"];

/** Choose how a deal goes. The 3D coins move to where the money would be. */
export function MoneyPicker({ ending, onChoose }: { ending: number; onChoose: (ending: number) => void }) {
  const split = SPLITS[ending];
  return (
    <>
      <div role="group" aria-label="How the deal goes" className="mt-8 flex flex-wrap gap-1.5">
        {ENDINGS.map((e, i) => (
          <button key={e.name} type="button" aria-pressed={i === ending} onClick={() => onChoose(i)} className={`btn max-sm:flex-[1_1_40%] ${i === ending ? "btn-strong" : "btn-quiet"}`}>
            {e.name}
          </button>
        ))}
      </div>
      <div className="till">
        {PLACES.map((name, i) => (
          <div key={name} data-pile={i} data-on={split[i] > 0}>
            <span>{name}</span>
            <Amount text={formatPaise(split[i] * COIN)} className="block text-[clamp(1.6rem,4.6vw,3.6rem)] leading-tight" />
          </div>
        ))}
      </div>
      <p aria-live="polite" className="mt-6 min-h-[3.2em] max-w-2xl text-lg text-muted">
        {ENDINGS[ending].says}
      </p>
    </>
  );
}
