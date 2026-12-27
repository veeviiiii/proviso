"use client";

import { clean, quickCommand } from "./phrases";

// What voice can do on the page itself: scroll, press something by its name, and type into a box while you speak.

const visible = (e: HTMLElement) => e.checkVisibility() && !e.closest(".voice, .mic");

export function scrollPage(to: "down" | "up" | "top" | "end") {
  const most = document.documentElement.scrollHeight;
  if (to === "down" || to === "up") scrollBy({ top: innerHeight * (to === "down" ? 0.8 : -0.8), behavior: "smooth" });
  else scrollTo({ top: to === "top" ? 0 : most, behavior: "smooth" });
}

export function setTheme(to: "light" | "dark" | "") {
  if (document.documentElement.dataset.theme !== to) document.querySelector<HTMLElement>('[aria-label="Switch between light and dark"]')?.click();
}

/** On these pages a button commits the person to something. Voice only follows links there. The rest needs a spoken yes. */
const COMMITS = /\/(agree|decide|submit|invite)$|^\/join\//;
const SKIP = new Set(["the", "a", "an", "my", "deal", "page", "button", "link", "tab", "please", "on", "to", "for", "of"]);
const words = (s: string) => {
  const all = clean(s).split(" ").filter(Boolean);
  const useful = all.filter((w) => !SKIP.has(w));
  return useful.length ? useful : all;
};

/** The button or link with this name: all of it, or one phrase of it ("Next" for "Next: check it"). Unless `exact`, most of its words will do. */
export function findByName(heard: string, exact = false): HTMLElement | null {
  const verb = /^\s*(please\s+)?(click|press|tap|hit|open|choose|select|pick|show me|show|go to|see|switch to)\s+(on\s+)?/i;
  const asked = verb.test(heard);
  const said = words(heard.replace(verb, ""));
  if (!said.length) return null;
  const same = (a: string[]) => a.length === said.length && a.every((w, i) => w === said[i]);
  let best: HTMLElement | null = null;
  let most = 0;
  for (const e of document.querySelectorAll<HTMLElement>(COMMITS.test(location.pathname) ? "a[href]" : "a[href], button:not(:disabled), summary")) {
    if (!visible(e) || (e instanceof HTMLAnchorElement && (e.origin !== location.origin || e.target === "_blank"))) continue;
    const name = e.getAttribute("aria-label") ?? e.innerText;
    const all = words(name);
    const share = said.every((w) => all.includes(w)) ? said.length / all.length : 0;
    const score = same(all) ? 3 : name.split(/[.,:;\n]/).some((p) => same(words(p))) ? 2 : !exact && (share >= 0.5 || (asked && share > 0)) ? share : 0;
    if (score > most) [best, most] = [e, score];
  }
  return best;
}

type Box = HTMLInputElement | HTMLTextAreaElement;
const isBox = (e: Element | null): e is Box => (e instanceof HTMLTextAreaElement || (e instanceof HTMLInputElement && /^(text|search|url)$/.test(e.type))) && !e.readOnly && visible(e);
let typing: { box: Box; was: string } | null = null;

function put(box: Box, text: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, text); // so React notices it
  box.dispatchEvent(new Event("input", { bubbles: true }));
}
const MARKS: Record<string, string> = { "full stop": ".", comma: ",", "question mark": "?", "new line": "\n" };
/** Leaves out the "um"s, and turns "comma" into a comma. */
const tidy = (s: string) =>
  s.replace(/\b(um+|uh+|erm|hmm+)\b[, ]*/gi, "").replace(/\s*\b(full stop|comma|question mark|new line)\b/gi, (_, w: string) => MARKS[w.toLowerCase()]).trim();
/** "my shop dot com slash order" as an address. */
function asLink(s: string) {
  const link = s.toLowerCase().replace(/\s+dot\s+/g, ".").replace(/\s+slash\s*/g, "/").replace(/\s+(dash|hyphen)\s+/g, "-").replace(/\s+/g, "");
  return /^https?:/.test(link) ? link : `https://${link}`;
}

/** Types what is being said into the box it is for, word by word. False when the words aren't for a box.
 *  "Write a note ..." and "the link is ..." say which box. Otherwise it is the box the person is in. */
export function typeInBox(heard: string, finished: boolean, onlyIfTold = false): boolean {
  const link = /^(?:please )?(?:add |put )?(?:the |my |a )?(?:link|website|web address)(?: is| to it is| to)?[:,]? (.+)$/i.exec(heard)?.[1];
  const told = /^(?:please )?(?:(?:add|write|make) (?:a |the )?note|type|write|dictate|note)(?: down| in| that| saying)?[:,]? (.+)$/i.exec(heard)?.[1];
  const boxes = [...document.querySelectorAll("main input, main textarea")].filter(isBox);
  const linkBox = link ? boxes.find((b) => b.inputMode === "url") : undefined;
  const noteBox = told && /^\W*(please )?((add|write|make) (a |the )?)?note/i.test(heard) ? boxes.find((b) => /note/i.test(b.closest("label")?.innerText ?? "")) : undefined;
  const mine = onlyIfTold ? undefined : boxes.find((b) => b === document.activeElement);
  const quick = quickCommand(heard);
  // On its own page a deal also appears in the box, but it still goes to the server, to be read back.
  const telling = !told && !onlyIfTold && location.pathname === "/new/deal" && (!quick || quick.action === "new_deal") ? boxes[0] : undefined;
  const box = linkBox ?? noteBox ?? (told ? (boxes.find((b) => b === document.activeElement) ?? boxes[0]) : (telling ?? mine));
  if (!box) return false;
  if (typing?.box !== box) typing = { box, was: box.value };
  if (linkBox) put(box, asLink(link!));
  else {
    const text = tidy(told ?? heard);
    const before = telling ? "" : typing.was;
    put(box, before ? `${before} ${text}` : text.charAt(0).toUpperCase() + text.slice(1));
  }
  if (finished) typing = null;
  return !telling;
}

/** Puts the box back as it was, when the words turned out to be a command. */
export function untype() {
  if (typing) put(typing.box, typing.was);
  typing = null;
}
