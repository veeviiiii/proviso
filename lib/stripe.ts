import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { AppError } from "./types";

// The only file that talks to Stripe.

export const paymentMode = (): "stripe" | "simulated" => (process.env.STRIPE_SECRET_KEY?.trim() ? "stripe" : "simulated");

function client() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new AppError("The Stripe key is missing, so this payment can't be changed right now.", 503);
  if (key.includes("_live_")) throw new AppError("This app only works with Stripe test keys. The key it was given is a live one.", 503);
  return new Stripe(key, { timeout: 15_000, maxNetworkRetries: 3 });
}

const isSim = (holdId: string) => holdId.startsWith("sim_");

function friendly(e: unknown): AppError {
  if (e instanceof AppError) return e;
  console.error("Stripe error:", (e as Error)?.message);
  if (e instanceof Stripe.errors.StripeCardError) return new AppError(`The card was refused: ${e.message}`, 402);
  if (e instanceof Stripe.errors.StripeAuthenticationError) return new AppError("Stripe did not accept the test key. It may have expired.", 503);
  if (e instanceof Stripe.errors.StripeConnectionError)
    return Object.assign(new AppError("The internet dropped while talking to Stripe. Please try again.", 503), { unknownOutcome: true });
  return new AppError("Stripe couldn't do that. Please try again.", 502);
}

/** Holds money on the test card without charging it. */
export async function hold(amountPaise: number, description: string, idempotencyKey: string): Promise<string> {
  if (paymentMode() === "simulated") return "sim_" + randomUUID();
  try {
    const pi = await client().paymentIntents.create(
      {
        amount: amountPaise,
        currency: process.env.CURRENCY || "inr",
        capture_method: "manual",
        allowed_payment_method_types: ["card"],
        payment_method: process.env.TEST_CARD || "pm_card_visa",
        confirm: true,
        return_url: "https://example.com",
        description,
      },
      { idempotencyKey },
    );
    if (pi.status !== "requires_capture") throw new AppError("The card did not accept the hold.", 402);
    return pi.id;
  } catch (e) {
    throw friendly(e);
  }
}

/** Takes `amountPaise` from a hold; the rest goes back to the payer. Returns what was really taken, or "gone". */
export async function capture(holdId: string, amountPaise: number): Promise<number | "gone"> {
  if (isSim(holdId)) return amountPaise;
  const stripe = client();
  try {
    const pi = await stripe.paymentIntents.capture(
      holdId,
      { amount_to_capture: amountPaise },
      { idempotencyKey: `capture:${holdId}:${amountPaise}` },
    );
    return pi.amount_received;
  } catch (e) {
    // Already captured or expired: ask Stripe what really happened instead of guessing.
    if (e instanceof Stripe.errors.StripeInvalidRequestError) {
      const pi = await stripe.paymentIntents.retrieve(holdId).catch(() => null);
      if (pi?.status === "succeeded") return pi.amount_received;
      if (pi?.status === "canceled") return "gone";
    }
    throw friendly(e);
  }
}

export async function cancel(holdId: string): Promise<void> {
  if (isSim(holdId)) return;
  const stripe = client();
  try {
    await stripe.paymentIntents.cancel(holdId);
  } catch (e) {
    const pi = await stripe.paymentIntents.retrieve(holdId).catch(() => null);
    if (pi?.status !== "canceled") throw friendly(e);
  }
}
