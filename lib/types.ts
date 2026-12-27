export type Side = "payer" | "worker";
export type PartStatus = "DRAFT" | "HELD" | "CHECKING" | "ASK" | "PAID" | "RELEASED";
export type Verdict = { verdict: "met" | "not_met" | "unsure"; reason: string; missing: string };

export type Submission = {
  id: string;
  link: string; // empty when a photo was sent
  photo?: string; // image type, when a photo was sent
  note: string;
  at: string; // set by the server; decides whether work was late
  step: string; // what the check is doing right now
};

export type Work = { link?: string; photo?: string; note: string };

export type Part = {
  id: string;
  title: string;
  requirement: string;
  quote: string;
  quoteFound: boolean;
  amountPaise: number;
  dueAt: string; // ISO, or "" when there is no deadline
  latePercent: number;
  status: PartStatus;
  holdId?: string;
  heldAt?: string; // when the money was held
  closedAt?: string; // when it was paid or went back
  holdAttempt?: number;
  submission?: Submission;
  verdict?: Verdict;
  message?: string; // plain-words note about the last thing that went wrong
  late?: boolean;
  paidPaise?: number;
};

export type Person = { accountId: string; name: string; phone: string };

export type Deal = {
  id: string;
  createdAt: string;
  chat: string;
  title: string;
  payer: string;
  worker: string;
  payerKey: string;
  workerKey: string;
  sample: boolean;
  spoken?: boolean; // made from a spoken instruction, not a chat
  aiMode: "sample" | "gemini";
  payMode?: "stripe" | "simulated"; // set when the money is held
  fundAttempt: number;
  strayHolds: string[]; // holds that could not be cancelled yet
  page?: string; // the Stripe page where the payer is holding the money
  parts: Part[];
  people?: Partial<Record<Side, Person>>; // who has agreed, once they are signed in
  invite?: { token: string; side: Side; phone?: string }; // open until the other person joins; a phone locks it to that number
  invitePhone?: string; // kept until the creator's side is known
  declinedBy?: string;
};

export type SideKeys = Partial<Record<Side, string>>;
export type Session = { createdAt: string; keys: Record<string, SideKeys>; accountId?: string };
export type Account = {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  salt: string;
  pinHash: string;
  wrongTries: number;
  lockedUntil: number;
  keys: Record<string, SideKeys>;
};
export type Db = { deals: Record<string, Deal>; sessions: Record<string, Session>; accounts: Record<string, Account> };

/** What the browser is allowed to see. No keys. */
export type DealView = Omit<Deal, "payerKey" | "workerKey" | "fundAttempt" | "strayHolds" | "page" | "people" | "invite" | "invitePhone"> & {
  sides: Side[];
  bothAgreed: boolean;
  sideChosen: boolean;
  usesPage: boolean; // holding the money goes through Stripe's own page
  invite?: { url: string; side: Side; phone?: string; registered?: boolean };
  contact?: { name: string; phone: string }; // the other person
};
/** One part as lists and totals need it. */
export type PartSummary = Pick<Part, "title" | "status" | "amountPaise" | "paidPaise" | "late" | "dueAt" | "heldAt" | "closedAt">;
export type DealSummary = {
  id: string;
  title: string;
  payer: string;
  worker: string;
  totalPaise: number;
  createdAt: string;
  sample: boolean;
  simulated: boolean; // the money was only pretend-held
  you: Side | null; // null when you play both sides, or haven't chosen yet
  phone: string; // the other person's number, once both are in
  stage: "starting" | "held" | "finished" | "declined";
  parts: PartSummary[];
  next: string;
  onYou: boolean;
  href: string;
  button: string;
};
export type Incoming = { token: string; title: string; from: string; side: Side; totalPaise: number };
export type Contact = { name: string; phone: string };

/** An error whose message is safe and useful to show to people. */
export class AppError extends Error {
  /** True when we can't know if the other service did it, so the same request must be repeated, not a new one. */
  unknownOutcome = false;
  constructor(message: string, public status = 400) {
    super(message);
  }
}
