export const formatPaise = (paise: number) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });

export const isLate = (dueAt: string, submittedAt: string) => !!dueAt && Date.parse(submittedAt) > Date.parse(dueAt);

/** What a part pays for work handed in at `submittedAt`. Integer paise, rounded down. */
export const payablePaise = (p: { amountPaise: number; dueAt: string; latePercent: number }, submittedAt: string) =>
  isLate(p.dueAt, submittedAt) ? Math.floor((p.amountPaise * (100 - p.latePercent)) / 100) : p.amountPaise;
