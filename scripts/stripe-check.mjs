// Proves the Stripe test key can hold, part-capture and cancel. Run: node scripts/stripe-check.mjs
import { existsSync } from "node:fs";
import Stripe from "stripe";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error("STRIPE_SECRET_KEY is empty");
if (key.includes("_live_")) throw new Error("Refusing to use a live key");
const stripe = new Stripe(key, { timeout: 20000 });
const currency = process.env.CURRENCY || "inr";
const payment_method = process.env.TEST_CARD || "pm_card_visa";

const hold = () =>
  stripe.paymentIntents.create({
    amount: 200000,
    currency,
    capture_method: "manual",
    allowed_payment_method_types: ["card"],
    payment_method,
    confirm: true,
    return_url: "https://example.com",
    description: "Proviso test",
  });

try {
  const [a, b] = await Promise.all([hold(), hold()]);
  console.log("a) hold    ", a.status, "(expect requires_capture)");
  const [c, d] = await Promise.all([
    stripe.paymentIntents.capture(a.id, { amount_to_capture: 160000 }),
    stripe.paymentIntents.cancel(b.id),
  ]);
  console.log("b) capture ", c.status, c.amount_received, "(expect succeeded 160000)");
  console.log("c) cancel  ", d.status, "(expect canceled)");
  if (a.status !== "requires_capture" || c.status !== "succeeded" || d.status !== "canceled") process.exitCode = 1;
} catch (e) {
  console.error("Stripe failed:", e.type, e.code, e.message);
  process.exitCode = 1;
}
