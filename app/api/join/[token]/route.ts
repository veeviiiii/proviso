import { answer, readBody } from "@/lib/api";
import { declineDeal, joinDeal, viewInvite } from "@/lib/engine";
import { requirePerson, saveKeys } from "@/lib/session";

type Ctx = { params: Promise<{ token: string }> };

export const GET = (_: Request, { params }: Ctx) => answer(async () => viewInvite((await params).token));

export const POST = (req: Request, { params }: Ctx) =>
  answer(async () => {
    const { decline } = await readBody(req);
    const { token } = await params;
    const person = await requirePerson();
    if (decline === true) return declineDeal(token, person).then(() => ({ declined: true }));
    const { id, keys } = await joinDeal(token, person);
    await saveKeys(id, keys);
    return { id };
  });
