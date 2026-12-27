// Matching spoken words in code: instant, free, and never invented. Used on the server and in the browser.

const clean = (s: string) => s.toLowerCase().normalize("NFC").replace(/[’']/g, "").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

const YES = new Set(["yes", "yeah", "yep", "yup", "haan", "han", "haanji", "sure", "confirm", "confirmed", "correct", "bilkul", "हाँ", "हां", "बिल्कुल"]);
const NO = new Set(["no", "nope", "nah", "nahi", "nahin", "nai", "na", "mat", "cancel", "stop", "ruko", "नहीं", "नही", "ना", "मत"]);
const POLITE = new Set(["please", "ji", "bhai", "yaar", "sir", "thats", "right", "do", "it", "go", "ahead", "i", "agree", "agreed", "जी", "भाई"]);
const GO = /^(ok |okay |please )*(go ahead|do it|go ahead and do it|haan kar do|kar do)( please)?$/;

/** Anything besides a plain yes is not a yes. */
export function yesOrNo(heard: string): "yes" | "no" | "unclear" {
  const words = clean(heard).split(" ").filter(Boolean);
  const yes = words.some((w) => YES.has(w));
  const no = words.some((w) => NO.has(w));
  if (GO.test(words.join(" ")) || (yes && words.every((w) => YES.has(w) || POLITE.has(w)))) return "yes";
  return no && !yes && words.length <= 4 ? "no" : "unclear";
}

const RESTATE = new Set("yes yeah haan han ok okay sure i agree agreed accept confirm to and then hold block lock pay release give submit send it the this that my money amount work photo picture link deal rupees rupee rs now please for him her them ji go ahead do part one two three first second third".split(" "));

/** "Agree and hold 500", said back to "Hold 500 rupees for Akshat?". It needs a word of agreement, the same action, the same amount, and nothing else. */
export function saysItBack(heard: string, asked: { action: string; rupees: number; name: string; part: number }): "yes" | "wrong amount" | null {
  const words = clean(heard.replace(/(\d),(?=\d)/g, "$1").replace(/₹/g, " ")).split(" ").filter(Boolean);
  const text = words.join(" ");
  if (!/\b(yes|yeah|haan|han|sure|agree|agreed|accept|confirm|go ahead)\b/.test(text)) return null;
  const name = new Set(clean(asked.name).split(" "));
  if (!words.every((w) => RESTATE.has(w) || name.has(w) || /^\d+$/.test(w))) return null;
  if (asked.action === "join") return /^(yes |yeah |haan |ok |okay )*i (agree|accept)( to (it|this|the deal|this deal))?$/.test(text) ? "yes" : null;
  const does: Record<string, RegExp> = { hold_money: /\b(hold|block|lock)\b/, pay_part: /\b(pay|release|give)\b/, submit_work: /\b(submit|send)\b/ };
  if (!does[asked.action]?.test(text) || Object.entries(does).some(([a, re]) => a !== asked.action && re.test(text))) return null;
  const said = quickCommand(`hold ${text}`); // only for the part number
  if (said?.part && asked.part && said.part !== asked.part) return null;
  const numbers = text.replace(/\bpart \d+/g, "").match(/\d+/g) ?? [];
  return numbers.every((n) => Number(n) === asked.rupees) ? "yes" : "wrong amount";
}

/** Finds "Proviso" as speech recognisers tend to write it, and returns the words after it. Null if it wasn't said. */
export function afterWakeWord(heard: string): string | null {
  const said = clean(heard);
  const found = [...said.matchAll(/\b(pro ?vis+o[sn]?|pro ?viz+o|pre ?viso|provides? (so|oh|o)|pro ?visor|pro vi so|proviso s|per ?viso|provisio|promiso|prov so|previous so)\b/g)].at(-1);
  return found ? said.slice(found.index + found[0].length).trim() : null;
}

/** A 10-digit Indian mobile number, however it was grouped when spoken. */
export function phoneIn(heard: string): string | null {
  const digits = heard.replace(/(?<=\d)[\s,.-]+(?=\d)/g, "");
  return /(?:^|\D)(?:\+?91|0)?([6-9]\d{9})(?!\d)/.exec(digits)?.[1] ?? null;
}

export type Quick = "new_deal" | "hold_money" | "submit_work" | "pay_part" | "keep_holding" | "status" | "join" | "decline" | "go_home" | "start_new" | "camera" | "help" | "back";

/** Everyday commands, understood without AI. Null means: ask the AI. */
export function quickCommand(heard: string): { action: Quick; part: number; amount: number | null } | null {
  const s = clean(heard).replace(/^(ok|okay|please|now|and|so|hey|can you|could you|i want to|lets|let us)\s+/g, "");
  const amount = /(\d[\d,]*)\s*(rupees|rs|ka|ke)?\b/.exec(heard.replace(/part\s+\d+/gi, "").replace(/[₹]/g, " "))?.[1];
  const words: Record<string, number> = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3 };
  const partWord = /\b(?:part|number)\s+(\d+|one|two|three)\b|\b(first|second|third)\b/.exec(s);
  const part = partWord ? Number(partWord[1]) || words[partWord[1] ?? partWord[2]] || 0 : 0;
  const is = (action: Quick) => ({ action, part, amount: amount ? Number(amount.replace(/,/g, "")) : null });

  // A condition means a whole new deal: "pay Akshat 500 when he sends the poster".
  const condition = /\b(when|once|if|after|for|jab|agar|upon|until)\b/.test(s);
  if (/^(pay|give|take|collect|get)\b/.test(s) && amount && /\b(when|once|if|after|jab|agar|upon)\b/.test(s)) return is("new_deal");
  if (/\b(keep holding|not yet|dont pay|do not pay|abhi nahi|dont release)\b/.test(s)) return is("keep_holding");
  if (/\b(dont|do not|not|cancel|mat|nahi|hold on|wait|ruko)\b/.test(s)) return null;
  if (/^(yes )?(i )?(agree|accept|hold|block|lock)\b/.test(s) && /\b(hold|block|lock)\b/.test(s)) return is("hold_money");
  if (/^(yes )?(i )?(agree|accept|join)( (it|this|the|deal|to|and|join|this deal|the deal))*$/.test(s)) return is("join");
  if (/^(decline|reject|refuse)\b/.test(s)) return is("decline");
  if (/\b(camera|take (a |the |another )?(photo|picture)|click (a |the )?(photo|picture)|photo (lo|le lo|khicho|kheencho))\b/.test(s)) return is("camera");
  if (/^(submit|hand in|send) ?(it|this|that|my|the|work|photo|picture|link|for|part|\d+|one|two|three|first|second|third|now| )*$/.test(s)) return is("submit_work");
  if (/^(pay|release)( (it|him|her|them|now|the|money|for|part|\d+|one|two|three|first|second|third))*$/.test(s)) return is("pay_part");
  if (/^(go )?back$/.test(s)) return is("back");
  if (/^(go |take me |open |show )?(to )?(me )?(the )?(home|home page|my deals|all deals|all my deals)$/.test(s)) return is("go_home");
  if (/^(start |make |create |open |begin )?(a |an )?(new|naya|another) (deal|payment)( with.*)?$/.test(s)) return is("start_new");
  if (/^(help|what can (i|you) (say|do))$/.test(s)) return is("help");
  if (!condition && /\b(status|what(s| is) (happening|missing|left|next|going on|still missing|pending)|what (do|should|can) i do|whose turn|waiting (for|on))\b/.test(s)) return is("status");
  return null;
}

/** Ends the conversation until the wake word is said again. */
export const isGoodbye = (heard: string) => /^(ok |okay )?(stop listening|go to sleep|sleep|thats all|thank you|thanks|bye|goodbye|never mind|nevermind|close|chup|bas)$/.test(clean(heard));

/** Browsers offer several guesses for the same sound. Take the one that means something here: a known name, a command, or an amount. */
export function bestGuess(guesses: string[], names: string[]): string {
  const known = names.map((n) => clean(n).split(" ")[0]);
  const score = (g: string) => (clean(g).split(" ").some((w) => known.includes(w)) ? 4 : 0) + (quickCommand(g) ? 2 : 0) + (/\d/.test(g) ? 1 : 0);
  return guesses.reduce((best, g) => (score(g) > score(best) ? g : best), guesses[0] ?? "");
}

/** How long to wait after the last word before acting on it. Short when the meaning is already clear. */
export function pauseAfter(heard: string, answering: boolean, sure: boolean): number {
  if (answering && yesOrNo(heard) !== "unclear") return 350;
  if (soundsUnfinished(heard)) return 2400;
  if (isGoodbye(heard)) return 400;
  const quick = quickCommand(heard);
  if (quick && quick.action !== "new_deal") return 400;
  if (!quick && /^(pay|give|take|collect|get)\b/.test(clean(heard))) return 2000; // "pay Akshat 500...": the condition is still to come
  return sure ? 700 : 1100;
}

/** True when the sentence sounds unfinished, so it is worth waiting a little longer. */
export const soundsUnfinished = (heard: string) =>
  /^\d{3,9}$/.test(heard.replace(/[\s,.+-]/g, "")) || // half a phone number
  /\b(when|once|if|after|jab|agar|for|to|the|a|an|and|of|with|by|he|she|they|is|ka|ki|ke|ko|pay|take|hold|part|from)$/.test(clean(heard));
