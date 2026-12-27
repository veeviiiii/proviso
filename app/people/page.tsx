"use client";

import { useRouter } from "next/navigation";
import { DealList } from "@/components/DealList";
import { Amount, Button, LinkButton } from "@/components/ui";
import { dealWith } from "@/lib/drafts";
import { people } from "@/lib/ledger";
import { formatPaise } from "@/lib/money";
import { useAccount } from "@/lib/useAccount";

export default function PeoplePage() {
  const { info } = useAccount();
  const router = useRouter();
  const all = people(info.deals);
  const start = (phone: string) => {
    dealWith.set(phone);
    router.push("/new/deal");
  };
  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-4xl font-semibold sm:text-5xl">People</h1>
        <p className="mt-2 text-lg text-muted">Everyone you have a deal with. Open a name to see your deals together.</p>
      </div>
      {!all.length && (
        <div className="rounded-2xl border border-dashed border-line p-6">
          <p className="text-muted">{info.me ? "Nobody yet. People appear here once you’ve both agreed a deal." : "Sign in to see the people you’ve dealt with."}</p>
          <LinkButton href={info.me ? "/new" : "/signin"} className="mt-4">
            {info.me ? "Start a new deal" : "Sign in"}
          </LinkButton>
        </div>
      )}
      <div className="divide-y divide-line border-y border-line">
        {all.map((p) => (
          <details key={p.phone} className="person group">
            <summary className="flex min-h-24 cursor-pointer list-none flex-wrap items-center gap-x-5 gap-y-2 py-4">
              <span className="wide grid size-14 shrink-0 place-items-center rounded-full bg-strong text-xl font-semibold text-on-strong">{p.name.slice(0, 1).toUpperCase()}</span>
              <span className="min-w-32 flex-1">
                <span className="block text-xl leading-tight font-semibold">{p.name}</span>
                <span className="block text-muted">
                  {p.deals.length} {p.deals.length === 1 ? "deal" : "deals"}
                  {p.open > 0 && `, ${p.open} open`}
                </span>
              </span>
              <span className="flex gap-6">
                <span>
                  <span className="block text-sm text-muted">You paid</span>
                  <Amount text={formatPaise(p.paid)} className="text-xl" />
                </span>
                <span>
                  <span className="block text-sm text-muted">Paid you</span>
                  <Amount text={formatPaise(p.received)} className="text-xl" />
                </span>
              </span>
              <span aria-hidden className="text-2xl text-muted transition-transform duration-300 group-open:rotate-90">
                ›
              </span>
            </summary>
            <div className="arrive space-y-4 pb-6">
              <p className="flex flex-wrap items-center gap-3">
                <Button onClick={() => start(p.phone)}>New deal with {p.name}</Button>
                <a href={`tel:+91${p.phone}`} className="btn btn-quiet">
                  Call {p.phone}
                </a>
              </p>
              <DealList deals={p.deals} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
