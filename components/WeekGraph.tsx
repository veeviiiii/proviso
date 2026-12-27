import { coinValue, type Week } from "@/lib/ledger";
import { formatPaise } from "@/lib/money";
import { Amount } from "./ui";

/** Money in and out by week, as stacks of coins. */
export function WeekGraph({ weeks, paid, received }: { weeks: Week[]; paid: number; received: number }) {
  const coin = coinValue(weeks);
  const stack = (paise: number, colour: string, w: number) =>
    paise > 0 && (
      <span>
        {Array.from({ length: Math.max(1, Math.round(paise / coin)) }, (_, k) => (
          <i key={k} className="edge" style={{ "--c": colour, "--k": k, "--w": w } as React.CSSProperties} />
        ))}
      </span>
    );
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="text-2xl font-semibold">Money by week</h2>
          <p className="text-muted">One coin is about {formatPaise(coin)}. Point at a week for the exact amount.</p>
        </div>
        <dl className="flex gap-8">
          {[
            { name: "You paid", paise: paid, colour: "var(--coin-out)" },
            { name: "You received", paise: received, colour: "var(--coin-in)" },
          ].map((x) => (
            <div key={x.name}>
              <dt className="flex items-center gap-2 text-muted">
                <i className="edge w-4" style={{ "--c": x.colour } as React.CSSProperties} />
                {x.name}
              </dt>
              <dd>
                <Amount text={formatPaise(x.paise)} className="text-3xl" />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="table mt-6">
        {weeks.map((w, i) => (
          <div key={w.label} className="wk" tabIndex={0} role="img" aria-label={`${w.label}: you paid ${formatPaise(w.paid)}, you received ${formatPaise(w.received)}`}>
            {stack(w.paid, i === weeks.length - 1 ? "var(--primary)" : "var(--coin-out)", i)}
            {stack(w.received, "var(--coin-in)", i)}
            <span className="tip block!" style={{ width: "auto" }}>
              Paid {formatPaise(w.paid)}
              <br />
              Received {formatPaise(w.received)}
            </span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-8 pt-2 text-center text-[13px] leading-tight text-muted sm:text-sm" aria-hidden>
        {weeks.map((w, i) => (
          <span key={w.label} className={i === weeks.length - 1 ? "font-semibold text-text" : ""}>
            {w.label}
          </span>
        ))}
      </div>
    </>
  );
}
