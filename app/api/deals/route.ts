import { answer, readBody } from "@/lib/api";
import { prepareDeal, saveDeal } from "@/lib/engine";
import { currentPerson, readPhone, saveKeys } from "@/lib/session";

export const POST = (req: Request) =>
  answer(async () => {
    const { chat, phone } = await readBody(req);
    const deal = await prepareDeal({ chat, phone: phone ? readPhone(phone) : undefined }, await currentPerson());
    const { id, keys } = await saveDeal(deal);
    await saveKeys(id, keys);
    return { id };
  });
