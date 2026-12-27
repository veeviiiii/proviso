import { formatPaise } from "@/lib/money";
import type { Part } from "@/lib/types";

/** The parts of a deal, read-only, for someone deciding whether to join. */
export function TermsList({ parts }: { parts: Part[] }) {
  return (
    <ol className="space-y-3">
      {parts.map((p, i) => (
        <li key={p.id} className="space-y-2 rounded-2xl border border-line bg-surface p-5">
          <p className="flex flex-wrap justify-between gap-2 font-semibold">
            <span>
              {i + 1}. {p.title}
            </span>
            <span>{formatPaise(p.amountPaise)}</span>
          </p>
          <p>{p.requirement}</p>
          {p.dueAt && (
            <p className="text-muted">
              Due {new Date(p.dueAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
              {p.latePercent > 0 && `. ${p.latePercent}% less if late`}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
