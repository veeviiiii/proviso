import { formatPaise } from "@/lib/money";
import type { Part } from "@/lib/types";

type Kind = "draft" | "held" | "paid" | "returned";
const LOOK: Record<Kind, { name: string; colour: string }> = {
  draft: { name: "Draft", colour: "bg-draft text-text" },
  held: { name: "Held", colour: "bg-held text-bg" },
  paid: { name: "Paid", colour: "bg-paid text-bg" },
  returned: { name: "Returned", colour: "bg-surface text-muted" },
};

function pieces(p: Part): { kind: Kind; paise: number }[] {
  if (p.status === "DRAFT") return [{ kind: "draft", paise: p.amountPaise }];
  if (p.status === "RELEASED") return [{ kind: "returned", paise: p.amountPaise }];
  if (p.status !== "PAID") return [{ kind: "held", paise: p.amountPaise }];
  const paid = p.paidPaise ?? p.amountPaise;
  return [
    { kind: "paid" as const, paise: paid },
    { kind: "returned" as const, paise: p.amountPaise - paid },
  ].filter((x) => x.paise > 0);
}

export function MoneyBar({ parts }: { parts: Part[] }) {
  const all = parts.flatMap(pieces);
  const sum = (kind: Kind) => all.filter((x) => x.kind === kind).reduce((n, x) => n + x.paise, 0);
  return (
    <section aria-label="Money in this deal">
      <div className="flex h-12 gap-1">
        {parts.map((p, i) => (
          <div key={p.id} className="flex min-w-0 overflow-hidden rounded-md border border-line" style={{ flex: `${p.amountPaise} 1 0` }}>
            {pieces(p).map((x) => (
              <div
                key={x.kind}
                title={`Part ${i + 1}: ${LOOK[x.kind].name} ${formatPaise(x.paise)}`}
                className={`flex min-w-0 items-center justify-center text-sm font-semibold ${LOOK[x.kind].colour}`}
                style={{ flex: `${x.paise} 1 0` }}
              >
                <span className="truncate px-1">{formatPaise(x.paise)}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {(Object.keys(LOOK) as Kind[])
          .filter((k) => k !== "returned" || sum(k) > 0)
          .map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span className={`size-3 rounded-sm border border-line ${LOOK[k].colour}`} />
              {LOOK[k].name} {formatPaise(sum(k))}
            </li>
          ))}
      </ul>
    </section>
  );
}
