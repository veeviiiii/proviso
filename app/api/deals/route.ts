import { answer, readBody } from "@/lib/api";
import { createDeal } from "@/lib/engine";
import { saveKeys } from "@/lib/session";

export const POST = (req: Request) =>
  answer(async () => {
    const { chat } = await readBody(req);
    const { id, payerKey, workerKey } = await createDeal(chat);
    await saveKeys(id, { payer: payerKey, worker: workerKey });
    return { id };
  });
