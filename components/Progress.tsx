const STAGES = ["Agree", "Hold money", "Send work", "Check", "Paid"];
const AT: Record<string, number> = { side: 0, invite: 0, declined: 0, agree: 1, submit: 2, checking: 3, decide: 3, finished: 5 };

/** Where the deal is, from start to finish. Each finished step is a coin seen from its edge. */
export function Progress({ stepKey }: { stepKey: string }) {
  const now = AT[stepKey] ?? 0;
  return (
    <ol className="flex gap-1.5 text-center text-xs sm:text-sm" aria-label="Steps of this deal">
      {STAGES.map((name, i) => (
        <li key={name} aria-current={i === now ? "step" : undefined} className={`flex-1 ${i === now ? "font-semibold" : i > now ? "text-muted" : ""}`}>
          <i className={`edge mb-1.5 ${i === now ? "edge-now" : ""}`} style={{ "--c": i < now ? "var(--paid)" : i === now ? "var(--primary)" : "var(--draft)" } as React.CSSProperties} />
          {name}
        </li>
      ))}
    </ol>
  );
}
