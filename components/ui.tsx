import Link from "next/link";

const look = (quiet?: boolean) => `btn ${quiet ? "btn-quiet" : "btn-key"}`;

export function Button({ quiet, className = "", ...props }: React.ComponentProps<"button"> & { quiet?: boolean }) {
  return <button {...props} className={`${look(quiet)} ${className}`} />;
}

export function LinkButton({ quiet, className = "", ...props }: React.ComponentProps<typeof Link> & { quiet?: boolean }) {
  return <Link {...props} className={`${look(quiet)} ${className}`} />;
}

/** An amount of money, always written the same way. */
export function Amount({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`amt ${className}`}>
      <i>₹</i>
      {text.replace("₹", "")}
    </span>
  );
}

export function ErrorNote({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="arrive rounded-xl border border-error px-4 py-3 text-error">
      {children}
    </p>
  );
}

/** One step: what this page is for, in one line, then what to do. */
export function StepPage({ title, lead, back, backText = "Back", children }: { title: string; lead?: React.ReactNode; back?: string; backText?: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        {back && (
          <Link href={back} className="press inline-flex min-h-11 items-center text-muted hover:text-text">
            ← {backText}
          </Link>
        )}
        <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
        {lead && <p className="mt-2 text-lg text-muted">{lead}</p>}
      </div>
      {children}
    </div>
  );
}

const PATHS = {
  home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z",
  deals: "M4 7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3a2 2 0 0 0 0 4v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-3a2 2 0 0 0 0-4zM14 6v3M14 11v2M14 15v3",
  history: "M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.500h4.500M12 8v4.500l3 1.800",
  people: "M12.500 8.500a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0zM3 20c.4-4 2.800-6 6-6s5.600 2 6 6M16 5.200a3.500 3.500 0 0 1 0 6.600M18 14.600c1.800.8 2.800 2.700 3 5.400",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14M13 6l6 6-6 6",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21",
  close: "M6 6l12 12M18 6L6 18",
  user: "M15.500 8.500a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0zM5 20c.5-4 3.200-6 7-6s6.500 2 7 6",
};
export type IconName = keyof typeof PATHS;
export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Mark({ className = "h-7 w-5" }: { className?: string }) {
  return (
    <svg viewBox="130 80 252 340" className={`shrink-0 ${className}`} aria-hidden>
      <path d="M190 232V186A66 66 0 0 1 318 166" fill="none" stroke="var(--held)" strokeWidth="42" strokeLinecap="round" />
      <circle cx="256" cy="298" r="112" fill="var(--primary)" />
      <path d="M206 300l36 36 64-70" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
