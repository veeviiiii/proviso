export function ModeBar({ payments, ai }: { payments: "stripe" | "simulated"; ai: "gemini" | "sample" }) {
  return (
    <div className="border-b border-line bg-surface px-4 py-2 text-center text-sm">
      {payments === "simulated" ? <b className="text-error">Simulated payments: no card is touched</b> : <span>Stripe test mode: no real money</span>}
      {ai === "sample" && <span className="text-muted"> · Sample AI answers until a Gemini key is added</span>}
    </div>
  );
}
