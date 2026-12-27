import { answer, readBody } from "@/lib/api";
import { createDeal } from "@/lib/engine";
import { currentPerson, saveKeys } from "@/lib/session";

export const POST = (req: Request) =>
  answer(async () => {
    const { chat } = await readBody(req);
    const { id, keys } = await createDeal(chat, await currentPerson());
    await saveKeys(id, keys);
    return { id };
  });
