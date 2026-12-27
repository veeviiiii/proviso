const STAGES = ["Agree", "Hold money", "Send work", "Check", "Paid"];
const AT: Record<string, number> = { side: 0, invite: 0, declined: 0, agree: 1, submit: 2, checking: 3, decide: 3, finished: 5 };

/** Where the deal is, from start to finish. */
export function Progress({ stepKey }: { stepKey: string }) {
  const now = AT[stepKey] ?? 0;
  return (
    <ol className="flex gap-1 text-center text-xs sm:text-sm" aria-label="Steps of this deal">
      {STAGES.map((name, i) => (
        <li key={name} aria-current={i === now ? "step" : undefined} className={`flex-1 border-t-4 pt-1 ${i < now ? "border-paid" : i === now ? "border-held font-semibold" : "border-line text-muted"}`}>
          {name}
        </li>
      ))}
    </ol>
  );
}
