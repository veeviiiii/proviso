import { clean, digitsIn, nameIn, phoneIn, pinIn, yesOrNo } from "./phrases";

// Signing in by talking. This only works out the next question. The PIN is never said back, and nothing here sends it anywhere.

export type Talk = { step: "which" | "name" | "phone" | "pin" | "again"; isNew: boolean; name: string; phone: string; pin: string };
/** `ready` means there is enough to sign in. A null talk means it was stopped. */
export type Turn = { talk: Talk | null; say: string; ready?: boolean };

export function questionOf({ step, isNew }: Talk): string {
  if (step === "which") return "Do you already have an account? Say yes, or say I'm new.";
  if (step === "name") return "What's your name?";
  if (step === "phone") return "What's your mobile number?";
  if (step === "again") return "Say the same PIN once more.";
  return isNew ? "Choose a 6-digit PIN, and say it." : "What's your 6-digit PIN?";
}
const ask = (talk: Talk, before = ""): Turn => ({ talk, say: `${before} ${questionOf(talk)}`.trim() });
const readBack = (phone: string) => `${[...phone.slice(0, 5)].join(" ")}, ${[...phone.slice(5)].join(" ")}.`;

/** `isNew` is null when we don't know yet whether they have an account. */
export const startTalk = (isNew: boolean | null): Turn =>
  ask({ step: isNew === null ? "which" : isNew ? "name" : "phone", isNew: isNew ?? true, name: "", phone: "", pin: "" }, isNew ? "Let's set you up." : "");

export function signInTurn(t: Talk, heard: string): Turn {
  const s = clean(heard);
  const phone = phoneIn(heard);
  const withPhone = (number: string) => ask({ ...t, phone: number, pin: "", step: t.isNew && !t.name ? "name" : "pin" }, readBack(number));

  if (/^(cancel|stop|quit|exit|leave it|forget it|never ?mind)( it| that| this)?$/.test(s)) return { talk: null, say: "Okay, I stopped." };
  if (/^(repeat|what|pardon|sorry|say (it|that) again|repeat (it|that)|come again)$/.test(s)) return ask(t);
  if (/^(start|begin) (over|again)$/.test(s)) return startTalk(t.isNew);
  if (/\b(im new|i am new|new here|register|sign( me)? up|(dont|do not) have (an |any )?account|no account|new account)\b/.test(s))
    return ask({ ...t, isNew: true, pin: "", step: !t.name ? "name" : t.phone ? "pin" : "phone" });
  if (/\b(have (an |my )?account|already (have|registered|did)|sign( me)? in|log( me)? in)\b/.test(s)) return ask({ ...t, isNew: false, pin: "", step: t.phone ? "pin" : "phone" });

  if (t.step === "which") {
    const answer = yesOrNo(heard);
    if (answer === "unclear" && !phone) return { talk: t, say: "Say yes if you have an account, or say I'm new." };
    const isNew = answer === "no";
    return phone && !isNew ? ask({ ...t, isNew: false, phone, step: "pin" }, readBack(phone)) : ask({ ...t, isNew, step: isNew ? "name" : "phone" });
  }

  // "No, that's wrong" is about what was just read back. "Change my name" and "change the number" work at any time.
  const wrong = /^(no|nope|nahi|wrong|incorrect|not (right|correct)|(thats|that is|its) (wrong|not)|go back|back|change|fix|correct)\b/.test(s);
  if (wrong && t.isNew && /\bname\b/.test(s)) {
    const name = /\bname (is|to)\b/.test(s) ? nameIn(heard) : null;
    return name ? ask({ ...t, name, pin: "", step: t.phone ? "pin" : "phone" }, `Okay, ${name}.`) : ask({ ...t, name: "", step: "name" });
  }
  if (phone && t.step !== "name") return withPhone(phone); // also "no, it's 98765..."
  if (wrong && t.step !== "name") {
    if (t.step === "phone" && t.isNew && !/\b(number|mobile|phone)\b/.test(s)) return ask({ ...t, name: "", step: "name" }, "Sorry.");
    return ask({ ...t, phone: "", pin: "", step: "phone" }, "Okay.");
  }

  if (t.step === "name") {
    const name = wrong ? null : nameIn(heard);
    return name ? ask({ ...t, name, step: t.phone ? "pin" : "phone" }, `Hi ${name}.`) : { talk: t, say: "Sorry, I didn't get that. Say just your name, or spell it." };
  }
  if (t.step === "phone") {
    const n = digitsIn(heard).length;
    return { talk: t, say: n ? `I heard ${n} ${n === 1 ? "digit" : "digits"}, and a mobile number has 10. Please say all of it.` : "Please say your 10-digit mobile number." };
  }
  const pin = pinIn(heard);
  if (!pin) {
    const n = digitsIn(heard).length;
    return { talk: t, say: n ? `I heard ${n} ${n === 1 ? "digit" : "digits"}, and the PIN has 6. Please say it again.` : "Please say the 6 digits of your PIN." };
  }
  if (t.step === "again") {
    // Said twice, because a digit heard wrong would lock them out later.
    return pin === t.pin ? { talk: t, say: "", ready: true } : ask({ ...t, pin: "", step: "pin" }, "Those two were different.");
  }
  return t.isNew ? ask({ ...t, pin, step: "again" }) : { talk: { ...t, pin }, say: "", ready: true };
}

/** What to ask after our sign-in said no. */
export function signInFailed(t: Talk, status: number | undefined, message: string): Turn {
  if (status === 409) return { talk: { ...t, isNew: false, pin: "", step: "pin" }, say: "This number already has an account. What's its PIN?" };
  if (status === 401) return { talk: { ...t, pin: "", step: "pin" }, say: `${message} Say your PIN again, or say change the number.` };
  if (status === 429) return { talk: null, say: message };
  return { talk: { ...t, pin: "", step: "pin" }, say: message };
}
