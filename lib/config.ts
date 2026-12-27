export const APP_NAME = "Proviso";
export const TAGLINE = "Deals that run themselves.";
export const APP_COLOUR = "#0C0C0E"; // same as the dark --bg in globals.css; the manifest can't read CSS

export const LIMITS = {
  chatChars: 12_000,
  noteChars: 1_000,
  maxParts: 10,
  minPartPaise: 50_00, // Stripe refuses very small card payments
  maxPartPaise: 5_00_000_00,
  maxDeadlineDays: 6, // card holds last about 7 days
  aiCallsPerMinute: 10,
  linkTimeoutMs: 8_000,
  linkMaxBytes: 1_000_000,
  photoMaxBytes: 4_000_000,
  screenshots: 5,
  audioSeconds: 60,
  confirmSeconds: 60,
};

export const SAMPLE_CHAT = `Rahul: Bhai Sharma Sweets ki website banani hai, kitna loge?
Vee: 5000
Rahul: Ok. 2000 jab site live ho jaye, shop ka naam aur menu prices ke saath
Rahul: Baaki 3000 jab customers form se order bhej sake
Vee: Done
Rahul: Order form kal raat 8 baje tak chahiye, late hua to 20% kat
Vee: Deal`;

/** Used by the voice button when there is no AI key. */
export const SAMPLE_SPEECH = "Pay Akshat 6,000 when customers can send an order from a form on the website";

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
export const isSampleChat = (chat: string) => squash(chat) === squash(SAMPLE_CHAT);
