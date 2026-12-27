export function Button({ quiet, className = "", ...props }: React.ComponentProps<"button"> & { quiet?: boolean }) {
  const look = quiet ? "border border-line text-text" : "bg-primary text-white";
  return <button {...props} className={`min-h-11 rounded-lg px-4 py-2 font-medium disabled:opacity-60 ${look} ${className}`} />;
}

export function ErrorNote({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg border border-error px-3 py-2 text-error">
      {children}
    </p>
  );
}
