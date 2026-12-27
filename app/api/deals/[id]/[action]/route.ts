import { answer, readBody } from "@/lib/api";
import { chooseSide, decide, fundDeal, makeLate, sendInvite, submitWork, viewDeal } from "@/lib/engine";
import { keysFor, ownOrigin, publicOrigin, readPhone, requirePerson, saveKeys } from "@/lib/session";
import { AppError, type Side } from "@/lib/types";

export const POST = (req: Request, { params }: { params: Promise<{ id: string; action: string }> }) =>
  answer(async () => {
    const { id, action } = await params;
    const body = await readBody(req, action === "submit" ? 6_000_000 : undefined);
    let keys = await keysFor(id);
    // The browser says which side it is acting as; the engine checks that side's key against the action.
    const as: Side = body.as === "worker" ? "worker" : "payer";
    const key = keys[as] ?? "";
    const partId = String(body.partId ?? "");
    if (action === "fund") {
      const { goTo } = await fundDeal(id, key, await ownOrigin(), body.returned === true);
      if (goTo) return { goTo };
    } else if (action === "submit") await submitWork(id, key, partId, body);
    else if (action === "decide") await decide(id, key, partId, body.decision);
    else if (action === "late") await makeLate(id, key);
    else if (action === "side") await saveKeys(id, (keys = await chooseSide(id, key, as, await requirePerson())));
    else if (action === "invite") await sendInvite(id, keys, readPhone(body.phone), await requirePerson());
    else throw new AppError("Unknown action.", 404);
    return viewDeal(id, Object.keys(keys) as Side[], await publicOrigin());
  });
