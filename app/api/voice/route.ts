import { answer, readBody } from "@/lib/api";
import { command } from "@/lib/voice";

export const POST = (req: Request) => answer(async () => command(await readBody(req, 3_500_000)));
