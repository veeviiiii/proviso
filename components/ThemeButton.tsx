"use client";

/** Switches between light and dark. The new colours open from the button. */
export function ThemeButton({ className = "" }: { className?: string }) {
  function flip(e: React.MouseEvent) {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    const change = () => {
      root.dataset.theme = next;
      try {
        localStorage.setItem("proviso-theme", next);
      } catch {} // private windows can't save it, but the switch still works
      window.dispatchEvent(new Event("proviso:theme"));
    };
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document
      .startViewTransition(change)
      .ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 550, easing: "cubic-bezier(.22,1,.36,1)", pseudoElement: "::view-transition-new(root)" }), () => {});
  }
  return (
    <button type="button" onClick={flip} aria-label="Switch between light and dark" title="Light or dark" className={`press grid size-11 place-items-center rounded-xl hover:bg-raised ${className}`}>
      <svg viewBox="0 0 24 24" className="sun size-5" aria-hidden>
        <circle cx="12" cy="12" r="8.500" fill="none" stroke="currentColor" strokeWidth="1.800" />
        <path d="M12 3.500a8.500 8.500 0 0 1 0 17z" fill="currentColor" />
      </svg>
    </button>
  );
}
