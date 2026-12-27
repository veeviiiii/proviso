// Matching spoken words in code: instant, free, and never invented. Used on the server and in the browser.

export const clean = (s: string) => s.toLowerCase().normalize("NFC").replace(/[’']/g, "").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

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

const DIGIT: Record<string, string> = {
  zero: "0", oh: "0", o: "0", nought: "0", shunya: "0", one: "1", ek: "1", two: "2", do: "2", three: "3", teen: "3", four: "4", char: "4", chaar: "4", five: "5", panch: "5", paanch: "5",
  six: "6", che: "6", chhe: "6", seven: "7", saat: "7", eight: "8", aath: "8", nine: "9", nau: "9",
  ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19",
};
const TENS: Record<string, string> = { twenty: "2", thirty: "3", forty: "4", fourty: "4", fifty: "5", sixty: "6", seventy: "7", eighty: "8", ninety: "9" };
const SOUNDS_LIKE: Record<string, string> = { to: "2", too: "2", tu: "2", for: "4", fore: "4", won: "1", ate: "8", tree: "3", free: "3", sex: "6", sicks: "6" };

/** The digits in what was said: "98 765", "nine eight double seven", "forty eight". `loose` also takes words that only sound like digits. */
export function digitsIn(heard: string, loose = false): string {
  let out = "";
  let times = 1;
  let tens = "";
  for (const w of clean(heard).split(" ")) {
    const d = /^\d+$/.test(w) ? w : (DIGIT[w] ?? (loose ? SOUNDS_LIKE[w] : undefined));
    if (tens) {
      const joined = d?.length === 1 && d !== "0"; // "forty eight" is 48, "forty zero" is 400
      out += tens + (joined ? d : "0");
      tens = "";
      if (joined) continue;
    }
    if (w === "double" || w === "triple") times = w === "double" ? 2 : 3;
    else if (TENS[w]) tens = TENS[w];
    else if (d) {
      out += d[0].repeat(times - 1) + d;
      times = 1;
    }
  }
  return out + (tens && `${tens}0`);
}

/** True when nothing but digits was said, such as a number or a PIN. */
export const onlyDigits = (heard: string) => clean(heard).split(" ").every((w) => /^(\d+|double|triple)$/.test(w) || w in DIGIT || w in TENS);

/** A 10-digit Indian mobile number, however it was grouped when spoken. */
export function phoneIn(heard: string): string | null {
  const digits = heard.replace(/(?<=\d)[\s,.-]+(?=\d)/g, "");
  const written = /(?:^|\D)(?:\+?91|0)?([6-9]\d{9})(?!\d)/.exec(digits)?.[1];
  if (written || /\b(rupees?|rs|pay|give|take|when)\b/.test(clean(heard))) return written ?? null;
  // Written out as words: "nine eight double seven..."
  for (const loose of [false, true]) {
    const spoken = /^(?:91|0)?([6-9]\d{9})$/.exec(digitsIn(heard, loose))?.[1];
    if (spoken) return spoken;
  }
  return null;
}

/** A 6-digit PIN. It is only ever compared and sent to our own sign-in, never shown or said back. */
export const pinIn = (heard: string) => [digitsIn(heard), digitsIn(heard, true)].find((d) => d.length === 6) ?? null;

/** A person's name: "my name is Riya", "Riya Shah", or spelled out as "R I Y A". */
export function nameIn(heard: string): string | null {
  const said = clean(heard)
    .replace(/^((hi|hello|hey|yes|yeah|ok|okay|so|well|um|uh|no|nahi|sorry|please)\s+)+/, "")
    .replace(/^.*\b(my name is|my names|name is|name to|i am|im|this is|call me|it is|its|mera naam|naam)\s+/, "")
    .replace(/\s+(hai|hoon|hu|here|speaking|please)$/, "");
  const words = said.split(" ").filter(Boolean);
  if (!words.length || words.length > 12 || /\d/.test(said)) return null;
  const parts = words.length > 1 && words.every((w) => w.length === 1) ? [words.join("")] : words;
  return parts.length > 4 ? null : parts.map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

/** Things the page does by itself: moving around, light and dark, signing in and out. */
export type PageCommand =
  | { do: "scroll"; to: "down" | "up" | "top" | "end" }
  | { do: "theme"; to: "light" | "dark" | "" }
  | { do: "open"; href: string; say: string }
  | { do: "signin" | "register" | "signout" | "back" | "flip" | "read" };

export function pageCommand(heard: string): PageCommand | null {
  const s = clean(heard).replace(/^((ok|okay|please|now|and|so|hey|can you|could you|will you|i want to|i would like to|lets|let us|just)\s+)+/, "").replace(/\s+(please|now)$/, "");
  const scroll = /^(?:scroll|go|move|page)(?: the page)? (down|up)(?: (?:a|bit|little|more|further|again|page))*$/.exec(s)?.[1];
  if (scroll) return { do: "scroll", to: scroll as "down" | "up" };
  if (/^(scroll|scroll more|keep (going|scrolling)|next section|show( me)? more|see more)$/.test(s)) return { do: "scroll", to: "down" };
  const edge = /^(?:scroll|go|jump|take me|back)(?: back)?(?: all the way)?(?: to| down to| up to)?(?: the)? (top|start|beginning|bottom|end)(?: of the page| of this page)?$/.exec(s)?.[1];
  if (edge) return { do: "scroll", to: edge === "bottom" || edge === "end" ? "end" : "top" };
  const shade = /^(?:(?:turn|switch|change|put|make|set|use|go|give me)(?: it| the page| the website| the site| the theme| on| to| back)*(?: a| the)? )?(dark|light|night|day|white|black)(?: mode| theme| colou?rs?| background)?(?: on)?$/.exec(s)?.[1];
  if (shade) return { do: "theme", to: /dark|night|black/.test(shade) ? "dark" : "light" };
  if (/^(change|switch|flip|toggle)( the)? (theme|mode|colou?rs?)$/.test(s)) return { do: "theme", to: "" };
  if (/^(sign|log)( me)? ?in( here| to proviso| to my account)?$|^login( me)?$/.test(s)) return { do: "signin" };
  if (/^(register|sign( me)? ?up|signup|(create|make|open|start)( me)? (an|a new|my|a|new) account|new account|join proviso)( me)?( here| on proviso)?$/.test(s)) return { do: "register" };
  if (/^(sign|log)( me)? ?(out|off)$/.test(s)) return { do: "signout" };
  if (/^(go |take me )?back$|^(previous|last) page$/.test(s)) return { do: "back" };
  if (/^(flip|toss|spin|turn)( the| that)? coin$/.test(s)) return { do: "flip" };
  if (/^read( (it|this|that|the page|this page|it out|it to me|this to me))?( aloud| out loud)?$/.test(s)) return { do: "read" };
  if (/^((show|tell) me )?(how (does|do) (it|this|proviso|this website) works?|how (it|this|proviso) works)$/.test(s)) return { do: "open", href: "/#how", say: "Both of you agree. The money is held. The work is checked. Then it pays itself." };
  const page = /^(?:(?:go|get|take me|bring me)(?: back)? to |open |show(?: me)? |see |view |try )?(?:the |my |all |all my |a )?(home|home page|overview|dashboard|deals|history|payments|payment history|transactions|people|contacts|sample|sample deal|demo|demo deal|example deal)(?: page| first)?$/.exec(s)?.[1];
  if (!page) return null;
  if (/^(home|overview|dash)/.test(page)) return { do: "open", href: "/", say: "Here is your overview." };
  if (page === "deals") return { do: "open", href: "/deals", say: "Here are your deals." };
  if (/^(people|contacts)$/.test(page)) return { do: "open", href: "/people", say: "Here are the people you deal with." };
  if (/^(sample|demo|example)/.test(page)) return { do: "open", href: "/sample", say: "This is a sample deal. Say make it run." };
  return { do: "open", href: "/history", say: "Here is your history." };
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
  (/^\d{3,9}$/.test(digitsIn(heard)) && onlyDigits(heard)) || // half a phone number
  /\b(when|once|if|after|jab|agar|for|to|the|a|an|and|of|with|by|he|she|they|is|ka|ki|ke|ko|pay|take|hold|part|from)$/.test(clean(heard));
