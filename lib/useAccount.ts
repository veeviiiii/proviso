"use client";

import { useCallback, useEffect, useState } from "react";
import { send } from "./browser";
import type { Contact, DealSummary, Incoming } from "./types";

export type AccountInfo = { me: { name: string; phone: string } | null; deals: DealSummary[]; incoming: Incoming[]; contacts: Contact[] };

/** Who is signed in, and their deals. `info` is null until loaded. */
export function useAccount() {
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const reload = useCallback(() => send<AccountInfo>("/api/account").then(setInfo, () => {}), []);
  useEffect(() => {
    reload();
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [reload]);
  const act = async (body: object) => {
    await send("/api/account", body);
    await reload();
  };
  return { info, act };
}
