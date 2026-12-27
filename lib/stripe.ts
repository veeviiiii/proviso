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

/** True when the payer types a card on Stripe's own page. STRIPE_PAGE=off skips the page and holds on Stripe's test card. */
export const usesPage = () => paymentMode() === "stripe" && process.env.STRIPE_PAGE?.trim() !== "off";
const currency = () => process.env.CURRENCY || "inr";

/** Opens a Stripe page that holds the whole amount without charging it. */
export async function openPage(deal: { id: string; items: { name: string; about: string; paise: number }[] }, doneUrl: string, backUrl: string): Promise<{ id: string; url: string }> {
  try {
    const s = await client().checkout.sessions.create({
      mode: "payment",
      client_reference_id: deal.id,
      allowed_payment_method_types: ["card"],
      line_items: deal.items.map((i) => ({ quantity: 1, price_data: { currency: currency(), unit_amount: i.paise, product_data: { name: i.name.slice(0, 200), description: i.about.slice(0, 300) || undefined } } })),
      // Each part needs its own hold, so the card is kept for the moment when this one is split up.
      ...(deal.items.length > 1 ? { customer_creation: "always" as const } : {}),
      payment_intent_data: { capture_method: "manual", description: "Proviso: whole deal", ...(deal.items.length > 1 ? { setup_future_usage: "off_session" as const } : {}) },
      custom_text: { submit: { message: "The money is held, not paid. Test mode: use card 4242 4242 4242 4242, any future date and any CVC." } },
      expires_at: Math.floor(Date.now() / 1000) + 45 * 60,
      success_url: doneUrl,
      cancel_url: backUrl,
    });
    return { id: s.id, url: s.url! };
  } catch (e) {
    throw friendly(e);
  }
}

/** How a Stripe page ended, asked from Stripe itself. The browser's word is never enough. */
export type PageResult = { state: "open"; url: string } | { state: "over" } | { state: "held"; dealId: string; holdId: string; paise: number; card?: Card };
export type Card = { customer: string; payment_method: string };
export async function readPage(sessionId: string): Promise<PageResult> {
  try {
    const s = await client().checkout.sessions.retrieve(sessionId, { expand: ["payment_intent"] });
    if (s.status === "open" && s.url) return { state: "open", url: s.url };
    const pi = s.payment_intent as Stripe.PaymentIntent | null;
    if (s.status !== "complete" || pi?.status !== "requires_capture") return { state: "over" };
    const idOf = (x: string | { id: string } | null) => (typeof x === "string" ? x : x?.id);
    const [customer, payment_method] = [idOf(pi.customer), idOf(pi.payment_method)];
    return { state: "held", dealId: s.client_reference_id ?? "", holdId: pi.id, paise: pi.amount_capturable, card: customer && payment_method ? { customer, payment_method } : undefined };
  } catch (e) {
    throw friendly(e);
  }
}

/** Holds money without charging it: on the card the payer gave on Stripe's page, or on Stripe's test card. */
export async function hold(amountPaise: number, description: string, idempotencyKey: string, card?: Card): Promise<string> {
  if (paymentMode() === "simulated") return "sim_" + randomUUID();
  try {
    const pi = await client().paymentIntents.create(
      {
        amount: amountPaise,
        currency: currency(),
        capture_method: "manual",
        allowed_payment_method_types: ["card"],
        ...(card ? { ...card, off_session: true } : { payment_method: process.env.TEST_CARD || "pm_card_visa", return_url: "https://example.com" }),
        confirm: true,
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
