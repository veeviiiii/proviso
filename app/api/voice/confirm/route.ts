import { answer, readBody } from "@/lib/api";
import { confirm } from "@/lib/voice";

export const POST = (req: Request) => answer(async () => confirm(await readBody(req, 6_500_000)));
