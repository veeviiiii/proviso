import type { EntryKind } from "@/lib/ledger";

const LOOK: Record<EntryKind, { edge: string; face: string; mark: React.ReactNode }> = {
  held: { edge: "var(--held)", face: "var(--coin-face)", mark: <path d="M14 14h12M14 18.500h12M14 14h4.500a4.500 4.500 0 0 1 0 9H14l8 6.500" stroke="var(--coin-held)" /> },
  paid: { edge: "var(--paid)", face: "var(--paid)", mark: <path d="M15 25l10-10M17 15h8v8" stroke="var(--bg)" strokeWidth="2.600" /> },
  received: { edge: "var(--paid)", face: "var(--paid)", mark: <path d="M25 15L15 25M23 25h-8v-8" stroke="var(--bg)" strokeWidth="2.600" /> },
  returned: { edge: "var(--muted)", face: "var(--surface)", mark: <path d="M18 14.500l-5 5.500 5 5.500M13.500 20H27" stroke="var(--text)" /> },
  unpaid: { edge: "var(--muted)", face: "var(--surface)", mark: <path d="M15 20h10" stroke="var(--text)" /> },
};

/** The little coin beside every line of history: held, paid out, received, or gone back. */
export function CoinIcon({ kind }: { kind: EntryKind }) {
  const { edge, face, mark } = LOOK[kind];
  return (
    <svg viewBox="0 0 40 40" className="size-10 shrink-0" fill="none" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="20" cy="20" r="18" stroke={edge} strokeWidth="3" strokeDasharray="1.900 1.240" strokeLinecap="butt" />
      <circle cx="20" cy="20" r="14.500" fill={face} />
      {mark}
    </svg>
  );
}

/** Days left, as the lit ridges on the edge of a coin. */
export function DaysRing({ days }: { days: number }) {
  return (
    <svg viewBox="0 0 48 48" className="size-11 shrink-0" role="img" aria-label={`${days} ${days === 1 ? "day" : "days"} left`}>
      {Array.from({ length: 28 }, (_, i) => (
        <path key={i} d="M24 2v4.500" transform={`rotate(${(i / 28) * 360} 24 24)`} stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" opacity={i < days * 4 ? 1 : 0.28} />
      ))}
      <text x="24" y="30" textAnchor="middle" fontSize="17" fontWeight="600" fill="currentColor">
        {days}
      </text>
    </svg>
  );
}
