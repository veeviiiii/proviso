"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { ThemeButton } from "@/components/ThemeButton";
import { Icon, type IconName, Mark } from "@/components/ui";
import { useAccount } from "@/lib/useAccount";

const PAGES: { href: string; name: string; icon: IconName }[] = [
  { href: "/", name: "Overview", icon: "home" },
  { href: "/deals", name: "Deals", icon: "deals" },
  { href: "/history", name: "History", icon: "history" },
  { href: "/people", name: "People", icon: "people" },
];

/** The frame around every page. The front page for visitors has its own. */
export function Shell({ notice, children }: { notice: React.ReactNode; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { info, act } = useAccount();
  useEffect(() => {
    const drift = () => document.documentElement.style.setProperty("--drift", String((scrollY * 0.12) % 140));
    addEventListener("scroll", drift, { passive: true });
    return () => removeEventListener("scroll", drift);
  }, []);

  // Leaves the page first. Some pages send people who aren't signed in to the sign-in page.
  async function signOut() {
    router.push("/");
    for (let i = 0; i < 200 && location.pathname !== "/"; i++) await new Promise((r) => setTimeout(r, 50));
    await act({ action: "signout" });
  }

  // Each page fades in. The page is not rebuilt for it, so a deal keeps what it knows between its steps.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    page.current?.animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 450, easing: "cubic-bezier(.22,1,.36,1)" });
  }, [path]);

  if (path === "/" && !info.me)
    return (
      <>
        <main>{children}</main>
        <footer className="relative z-1 px-5 pt-6 pb-32 text-center text-muted">{notice}</footer>
      </>
    );
  const need = info.incoming.length + info.deals.filter((d) => d.onYou).length;
  const on = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/deals" && /^\/(deal|join|new)/.test(path)));
  return (
    <div className="mx-auto max-w-[1440px] lg:grid lg:grid-cols-[216px_minmax(0,1fr)] lg:gap-10 lg:px-8">
      <aside className="sticky top-0 hidden h-dvh flex-col py-6 lg:flex">
        <Link href="/" className="wide mb-6 inline-flex min-h-11 items-center gap-2.5 px-3 text-xl font-semibold">
          <Mark /> Proviso
        </Link>
        <nav aria-label="Pages" className="space-y-1">
          {PAGES.map((p) => (
            <Link key={p.href} href={p.href} aria-current={on(p.href) ? "page" : undefined} className={`press flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition-colors ${on(p.href) ? "bg-strong text-on-strong" : "text-muted hover:bg-raised hover:text-text"}`}>
              <Icon name={p.icon} /> {p.name}
              {p.href === "/deals" && need > 0 && (
                <span className="ml-auto grid min-w-6 place-items-center rounded-full bg-primary px-1.5 text-sm text-white" title={`${need} need you`}>
                  {need}
                </span>
              )}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <div className="flex min-h-16 flex-wrap items-center gap-2 px-4 pt-2 sm:px-6 lg:px-0 lg:pt-6">
          <Link href="/" aria-label="Proviso, overview" className="mr-auto inline-flex size-11 items-center lg:hidden">
            <Mark />
          </Link>
          <p className="mr-auto text-sm leading-tight text-muted max-lg:order-last max-lg:basis-full">{notice}</p>
          <ThemeButton />
          {info.me ? (
            <button type="button" data-signout onClick={() => void signOut()} className="press min-h-11 rounded-xl px-3 text-sm whitespace-nowrap text-muted hover:bg-raised hover:text-text">
              Sign out {info.me.name}
            </button>
          ) : (
            <Link href="/signin" className="press inline-flex min-h-11 items-center rounded-xl px-3 font-medium hover:bg-raised">
              Sign in
            </Link>
          )}
        </div>
        <main className="overflow-x-clip px-4 pt-4 pb-52 sm:px-6 lg:px-0 lg:pb-24">
          <div ref={page}>
            {children}
          </div>
        </main>
      </div>
      <nav aria-label="Pages" className="dock lg:hidden">
        <svg viewBox="0 0 351 84" preserveAspectRatio="none" aria-hidden>
          <path d="M20 18H112C136 18 138 2 175.500 2S215 18 239 18H331A20 20 0 0 1 351 38V64A20 20 0 0 1 331 84H20A20 20 0 0 1 0 64V38A20 20 0 0 1 20 18Z" />
        </svg>
        <div>
          {PAGES.map((p, i) => (
            <Link key={p.href} href={p.href} aria-current={on(p.href) ? "page" : undefined} className={`press ${i === 2 ? "col-start-4" : ""}`}>
              <Icon name={p.icon} />
              {p.name}
              {p.href === "/deals" && need > 0 && <b aria-label={`${need} need you`} />}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
