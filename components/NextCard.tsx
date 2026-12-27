import type { Step } from "@/lib/steps";
import { LinkButton } from "./ui";

/** The one thing to do now, or who everyone is waiting for. */
export function NextCard({ step, hint }: { step: Step; hint?: string }) {
  return (
    <section className={`space-y-3 rounded-lg border bg-surface p-4 ${step.onYou ? "border-held" : "border-line"}`}>
      <h2 className="text-sm font-semibold text-muted">{step.onYou ? "Do this now" : step.key === "finished" || step.key === "declined" ? "Done" : "Nothing for you to do yet"}</h2>
      <p className="text-lg font-semibold">{step.next}</p>
      {hint && <p className="text-muted">{hint}</p>}
      {step.button && (
        <LinkButton href={step.href} quiet={!step.onYou} className="w-full sm:w-auto">
          {step.button}
        </LinkButton>
      )}
    </section>
  );
}
