"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ModeNote } from "@/components/ModeNote";
import { Progress } from "@/components/Progress";
import { SideSwitch } from "@/components/SideSwitch";
import { ErrorNote } from "@/components/ui";
import { send } from "@/lib/browser";
import { endOwnAction, ownAction } from "@/lib/drafts";
import { nextStep, type Step } from "@/lib/steps";
import type { DealView, Side } from "@/lib/types";

type Deal = {
  deal: DealView;
  as: Side;
  step: Step;
  busy: string;
  /** The problem to show on this page, if the last action failed here. */
  error: string;
  /** Does one thing to the deal. `page` is where a problem is shown. True when it worked. */
  act: (action: string, body?: object, page?: string) => Promise<boolean>;
};
const Context = createContext<Deal | null>(null);
export const useDeal = () => useContext(Context)!;

/** Loads one deal and keeps it fresh for all of its step pages. */
export function DealProvider({ id, children }: { id: string; children: React.ReactNode }) {
  const path = usePathname();
  const [deal, setDeal] = useState<DealView | null>(null);
  const [as, setAs] = useState<Side>("payer");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState({ page: "", text: "" });
  const [loadError, setLoadError] = useState("");
  const first = useRef(true);

  const load = useCallback(async () => {
    try {
      const d = await send<DealView>(`/api/deals/${id}`);
      setDeal(d);
      if (first.current || !d.sample) setAs(d.sides[0]);
      first.current = false;
      setLoadError("");
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [id]);

  const working = !!busy || !!deal?.parts.some((p) => p.status === "CHECKING");
  useEffect(() => {
    void load();
    const timer = setInterval(load, working ? 700 : 3000); // reads our own data only, never Stripe
    window.addEventListener("proviso:changed", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("proviso:changed", load);
    };
  }, [load, working]);

  async function act(action: string, body: object = {}, page = path) {
    setBusy(action);
    setError({ page: "", text: "" });
    ownAction.busy = true;
    let leaving = false;
    try {
      const d = await send<DealView & { goTo?: string }>(`/api/deals/${id}/${action}`, { as, ...body });
      if (d.goTo) {
        leaving = true; // to Stripe's page, which sends them back here
        location.assign(d.goTo);
        return false;
      }
      setDeal(d);
      if (!d.sample) setAs(d.sides[0]);
      return true;
    } catch (e) {
      setError({ page, text: (e as Error).message });
      await load();
      return false;
    } finally {
      endOwnAction();
      if (!leaving) setBusy("");
    }
  }
  // Back from Stripe with the browser's back button: the page is still as they left it, so free its button.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => void (e.persisted && setBusy(""));
    addEventListener("pageshow", back);
    return () => removeEventListener("pageshow", back);
  }, []);

  if (!deal)
    return loadError ? (
      <div className="space-y-3">
        <ErrorNote>{loadError}</ErrorNote>
        <Link href="/" className="inline-flex min-h-11 items-center text-held">
          ← Your deals
        </Link>
      </div>
    ) : (
      <p className="text-muted">Loading the deal…</p>
    );

  const step = nextStep(deal, !deal.sample && deal.sides.length > 1 ? null : as);
  return (
    <Context.Provider value={{ deal, as, step, busy, error: error.page === path ? error.text : "", act }}>
      <div className="space-y-5">
        {deal.sample && deal.sides.length > 1 && <SideSwitch payer={deal.payer} worker={deal.worker} value={as} onChange={setAs} />}
        <Progress stepKey={step.key} />
        {deal.aiMode === "sample" && <ModeNote />}
        {loadError && <ErrorNote>{loadError}</ErrorNote>}
        {children}
      </div>
    </Context.Provider>
  );
}
