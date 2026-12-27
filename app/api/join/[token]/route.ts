import { answer, readBody } from "@/lib/api";
import { joinDeal, viewInvite } from "@/lib/engine";
import { requirePerson, saveKeys } from "@/lib/session";

type Ctx = { params: Promise<{ token: string }> };

export const GET = (_: Request, { params }: Ctx) => answer(async () => viewInvite((await params).token));

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => {
    await readBody(req);
    const { id, keys } = await joinDeal((await params).token, await requirePerson());
    await saveKeys(id, keys);
    return { id };
  });
