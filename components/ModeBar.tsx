/** Says plainly that no real money moves. */
export function ModeBar({ payments, ai }: { payments: "stripe" | "simulated"; ai: "gemini" | "sample" }) {
  return (
    <>
      {payments === "simulated" ? <b className="text-error">Simulated payments: no card is touched</b> : <span>Stripe test mode: no real money</span>}
      {ai === "sample" && <span> · Sample AI answers until a Gemini key is added</span>}
    </>
  );
}
