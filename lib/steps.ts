import type { Part, Side } from "./types";

type StepInfo = {
  id: string;
  payer: string;
  worker: string;
  parts: Part[];
  bothAgreed: boolean;
  sideChosen: boolean;
  invite?: { side: Side; phone?: string };
  declinedBy?: string;
};
export type Step = { key: string; next: string; onYou: boolean; href: string; button: string };

/** In plain words: what has to happen next in a deal, whose turn it is, and which page does it. */
export function nextStep(d: StepInfo, side: Side | null): Step {
  const page = (path = "") => `/deal/${d.id}${path}`;
  const mine = (key: string, next: string, path: string, button: string): Step => ({ key, next, onYou: true, href: page(path), button });
  const wait = (key: string, next: string, path = ""): Step => ({ key, next, onYou: false, href: page(path), button: "" });
  const at = (s: Part["status"]) => d.parts.findIndex((p) => p.status === s) + 1;

  if (d.declinedBy) return wait("declined", `${d.declinedBy} said no to this deal. No money was held.`);
  if (!d.sideChosen) return mine("side", "Say which side you are on", "/side", "Choose your side");
  if (!d.bothAgreed) {
    const them = d.invite ? d[d.invite.side] : "the other person";
    return d.invite?.phone
      ? { ...wait("invite", `Waiting for ${them} to agree. The deal was sent to ${d.invite.phone}`, "/invite"), button: "See the invite" }
      : mine("invite", `Send the deal to ${them}`, "/invite", `Send it to ${them}`);
  }
  if (at("DRAFT")) return side === "worker" ? wait("agree", `Waiting for ${d.payer} to hold the money`) : mine("agree", "Hold the money, so the work can start", "/agree", "Hold the money");
  if (side === "worker" && at("HELD") && !at("CHECKING")) return mine("submit", `Send your work for part ${at("HELD")}`, `/part/${at("HELD")}/submit`, "Send the work");
  if (at("CHECKING")) return { ...wait("checking", "The AI is checking the work", `/part/${at("CHECKING")}`), button: "See the check" };
  if (at("ASK")) return side === "worker" ? wait("decide", `Waiting for ${d.payer} to decide on part ${at("ASK")}`) : mine("decide", `Decide on part ${at("ASK")}. The AI wasn't sure`, `/part/${at("ASK")}/decide`, "Look and decide");
  if (at("HELD")) return side === "payer" ? wait("submit", `The money is held. Waiting for ${d.worker} to send the work`) : mine("submit", `Send your work for part ${at("HELD")}`, `/part/${at("HELD")}/submit`, "Send the work");
  return wait("finished", "This deal is finished");
}
