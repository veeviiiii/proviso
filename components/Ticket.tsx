import Link from "next/link";

/** Bars drawn from the deal's own number, so each ticket has its own. */
function Bars({ code }: { code: string }) {
  return (
    <span className="bars" aria-hidden>
      {[...`${code}${code}`].slice(0, 26).map((c, i) => (
        <i key={i} style={{ width: 1 + (c.charCodeAt(0) % 3), marginRight: c.charCodeAt(0) % 4 === 0 ? 2 : 0 }} />
      ))}
    </span>
  );
}
export const ticketNo = (id: string) => `No. ${id.slice(0, 8).toUpperCase().replace(/(.{4})/, "$1 ")}`;

/** A deal, or one part of it, as a ticket with a stub that tears off. */
export function Ticket({ code, stub, href, mine, done, label, children }: { code: string; stub: React.ReactNode; href?: string; mine?: boolean; done?: boolean; label?: string; children: React.ReactNode }) {
  const inside = (
    <span className={`ticket ${mine ? "mine" : ""} ${done ? "done" : ""}`}>
      <span className="ticket-body block">{children}</span>
      <span className="ticket-stub">
        <span className="block">{stub}</span>
        <Bars code={code} />
      </span>
    </span>
  );
  return href ? (
    <Link href={href} aria-label={label} className="ticket-wrap">
      {inside}
    </Link>
  ) : (
    <div className="ticket-wrap">{inside}</div>
  );
}
