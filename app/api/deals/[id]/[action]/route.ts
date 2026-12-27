import { answer, readBody } from "@/lib/api";
import { decide, fundDeal, makeLate, submitWork, viewDeal } from "@/lib/engine";
import { keysFor } from "@/lib/session";
import { AppError, type Side } from "@/lib/types";

export const POST = (req: Request, { params }: { params: Promise<{ id: string; action: string }> }) =>
  answer(async () => {
    const { id, action } = await params;
    const body = await readBody(req, action === "submit" ? 6_000_000 : undefined);
    const keys = await keysFor(id);
    // The browser says which side it is acting as; the engine checks that side's key against the action.
    const key = (body.as === "payer" ? keys.payer : body.as === "worker" ? keys.worker : "") ?? "";
    const partId = String(body.partId ?? "");
    if (action === "fund") await fundDeal(id, key);
    else if (action === "submit") await submitWork(id, key, partId, body);
    else if (action === "decide") await decide(id, key, partId, body.decision);
    else if (action === "late") await makeLate(id, key);
    else throw new AppError("Unknown action.", 404);
    return viewDeal(id, Object.keys(keys) as Side[]);
  });
