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
  submission?: Submission;
  verdict?: Verdict;
  message?: string; // plain-words note about the last thing that went wrong
  late?: boolean;
  paidPaise?: number;
};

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
  aiMode: "sample" | "gemini";
  payMode?: "stripe" | "simulated"; // set when the money is held
  fundAttempt: number;
  strayHolds: string[]; // holds that could not be cancelled yet
  parts: Part[];
};

export type Session = { createdAt: string; keys: Record<string, Partial<Record<Side, string>>> };
export type Db = { deals: Record<string, Deal>; sessions: Record<string, Session> };

/** What the browser is allowed to see. No keys. */
export type DealView = Omit<Deal, "payerKey" | "workerKey" | "fundAttempt" | "strayHolds"> & { sides: Side[] };

/** An error whose message is safe and useful to show to people. */
export class AppError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
