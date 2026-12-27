import { answer } from "@/lib/api";
import { viewDeal } from "@/lib/engine";
import { keysFor, publicOrigin } from "@/lib/session";
import type { Side } from "@/lib/types";

export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => {
    const { id } = await params;
    return viewDeal(id, Object.keys(await keysFor(id)) as Side[], await publicOrigin());
  });
