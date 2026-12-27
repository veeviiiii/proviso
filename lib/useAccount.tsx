"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { AccountInfo } from "./account";
import { send } from "./browser";

type Account = { info: AccountInfo; act: (body: object) => Promise<void> };
const Context = createContext<Account | null>(null);

/** Who is signed in, and their deals. One copy for the whole app, kept fresh. */
export const useAccount = () => useContext(Context)!;

export function AccountProvider({ start, children }: { start: AccountInfo; children: React.ReactNode }) {
  const [info, setInfo] = useState(start);
  const reload = useCallback(() => send<AccountInfo>("/api/account").then(setInfo, () => {}), []);
  useEffect(() => {
    const timer = setInterval(() => document.hidden || void reload(), 5000); // our own data only, never Stripe
    window.addEventListener("proviso:changed", reload);
    return () => {
      clearInterval(timer);
      window.removeEventListener("proviso:changed", reload);
    };
  }, [reload]);
  const value = useMemo(
    () => ({
      info,
      act: async (body: object) => {
        await send("/api/account", body);
        await reload();
      },
    }),
    [info, reload],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
