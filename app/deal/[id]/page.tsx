"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatCard } from "@/components/ChatCard";
import { ChooseSide } from "@/components/ChooseSide";
import { InviteCard } from "@/components/InviteCard";
import { MoneyBar } from "@/components/MoneyBar";
import { PartCard } from "@/components/PartCard";
import { SideSwitch } from "@/components/SideSwitch";
import { Button, ErrorNote } from "@/components/ui";
import { send, shrinkPhoto } from "@/lib/browser";
import { workDrafts } from "@/lib/drafts";
import { formatPaise, isLate } from "@/lib/money";
import type { DealView, Side } from "@/lib/types";

export default function DealPage() {
  const { id } = useParams<{ id: string }>();
  const [deal, setDeal] = useState<DealView | null>(null);
  const [as, setAs] = useState<Side>("payer");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState<{ where: string; text: string } | null>(null);
  const first = useRef(true);

  const load = useCallback(async () => {
    try {
      const d = await send<DealView>(`/api/deals/${id}`);
      setDeal(d);
      if (first.current) setAs(d.sides[0]);
      first.current = false;
      setError((e) => (e?.where === "load" ? null : e));
    } catch (e) {
      setError({ where: "load", text: (e as Error).message });
    }
  }, [id]);

  const working = !!busy || !!deal?.parts.some((p) => p.status === "CHECKING");
  useEffect(() => {
    load();
    const timer = setInterval(load, working ? 700 : 4000); // reads our own data only, never Stripe
    return () => clearInterval(timer);
  }, [load, working]);

  async function act(action: string, body: object = {}, where = action) {
    setBusy(where);
    setError(null);
    try {
      const d = await send<DealView>(`/api/deals/${id}/${action}`, { as, ...body });
      setDeal(d);
      if (!d.sample) setAs(d.sides[0]);
    } catch (e) {
      setError({ where, text: (e as Error).message });
      await load();
    } finally {
      setBusy("");
    }
  }

  if (!deal) return error ? <ErrorNote>{error.text}</ErrorNote> : <p className="text-muted">Loading the deal…</p>;

  const total = deal.parts.reduce((sum, p) => sum + p.amountPaise, 0);
  const draft = deal.parts.some((p) => p.status === "DRAFT");

  const canMakeLate =
    deal.sample && as === "payer" && deal.parts.some((p) => p.status === "HELD" && p.dueAt && !isLate(p.dueAt, new Date().toISOString()));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{deal.title}</h1>
        <p className="text-muted">
          {deal.payer} pays {deal.worker}
          {deal.aiMode === "sample" && " · Sample answers, not real AI"}
        </p>
        {deal.contact && (
          <p className="text-muted">
            {deal.contact.name}: <a href={`tel:+91${deal.contact.phone}`}>{deal.contact.phone}</a>
          </p>
        )}
      </div>

      <MoneyBar parts={deal.parts} />
      {deal.sample && deal.sides.length > 1 && <SideSwitch payer={deal.payer} worker={deal.worker} value={as} onChange={setAs} />}
      {error?.where === "load" && <ErrorNote>{error.text}</ErrorNote>}

      {!deal.sample && deal.sides.length > 1 && (
        <>
          <ChooseSide payer={deal.payer} worker={deal.worker} busy={!!busy} onChoose={(side) => act("side", { as: side })} />
          {error?.where === "side" && <ErrorNote>{error.text}</ErrorNote>}
        </>
      )}
      {deal.invite && <InviteCard url={deal.invite.url} name={deal[deal.invite.side]} />}

      {draft && deal.bothAgreed && (
        <section className="space-y-3 rounded-lg border border-line bg-surface p-4">
          {as === "payer" ? (
            <>
              <p>
                Check the parts below. If you agree, {formatPaise(total)} is held on your card. {deal.worker} is paid only when each part is done.
              </p>
              <Button disabled={!!busy} onClick={() => act("fund")}>
                {busy === "fund" ? "Holding the money…" : `Agree and hold ${formatPaise(total)}`}
              </Button>
            </>
          ) : (
            <p>
              Waiting for {deal.payer} to agree and hold {formatPaise(total)}.
            </p>
          )}
          {error?.where === "fund" && <ErrorNote>{error.text}</ErrorNote>}
        </section>
      )}

      {canMakeLate && (
        <div className="space-y-2">
          <Button quiet disabled={!!busy} onClick={() => act("late")}>
            Make it late (demo)
          </Button>
          {error?.where === "late" && <ErrorNote>{error.text}</ErrorNote>}
        </div>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Parts of the deal</h2>
        {deal.parts.map((part, i) => (
          <PartCard
            key={part.id}
            number={i + 1}
            part={part}
            as={as}
            payer={deal.payer}
            worker={deal.worker}
            simulated={deal.payMode === "simulated"}
            busy={busy === part.id}
            error={error?.where === part.id ? error.text : ""}
            photoUrl={part.submission?.photo ? `/api/deals/${id}/photo/${part.submission.id}` : ""}
            readPhoto={shrinkPhoto}
            onDraft={(work) => workDrafts.set(part.id, work)}
            onSubmit={(work) => act("submit", { partId: part.id, ...work }, part.id)}
            onDecide={(decision) => act("decide", { partId: part.id, decision }, part.id)}
          />
        ))}
      </section>

      <ChatCard title={deal.spoken ? "What was said" : "The chat"} chat={deal.chat} quotes={deal.parts.filter((p) => p.quoteFound).map((p) => p.quote)} />
    </div>
  );
}
