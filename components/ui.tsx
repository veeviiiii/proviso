import Link from "next/link";

const look = (quiet?: boolean) => `min-h-11 rounded-lg px-4 py-2 font-medium disabled:opacity-60 ${quiet ? "border border-line text-text" : "bg-primary text-white"}`;

export function Button({ quiet, className = "", ...props }: React.ComponentProps<"button"> & { quiet?: boolean }) {
  return <button {...props} className={`${look(quiet)} ${className}`} />;
}

export function LinkButton({ quiet, className = "", ...props }: React.ComponentProps<typeof Link> & { quiet?: boolean }) {
  return <Link {...props} className={`inline-flex items-center justify-center text-center ${look(quiet)} ${className}`} />;
}

export function ErrorNote({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg border border-error px-3 py-2 text-error">
      {children}
    </p>
  );
}

/** One step: what this page is for, in one line, then what to do. */
export function StepPage({ title, lead, back, backText = "Back", children }: { title: string; lead?: React.ReactNode; back?: string; backText?: string; children?: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <div>
        {back && (
          <Link href={back} className="inline-flex min-h-11 items-center text-muted">
            ← {backText}
          </Link>
        )}
        <h1 className="text-2xl font-semibold">{title}</h1>
        {lead && <p className="mt-1 text-muted">{lead}</p>}
      </div>
      {children}
    </div>
  );
}
