import { accountInfo } from "@/lib/account";
import { answer, readBody } from "@/lib/api";
import { register, signIn, signOut } from "@/lib/session";
import { AppError } from "@/lib/types";

export const GET = () => answer(accountInfo);

export const POST = (req: Request) =>
  answer(async () => {
    const body = await readBody(req);
    if (body.action === "register") await register(body.name, body.phone, body.pin);
    else if (body.action === "signin") await signIn(body.phone, body.pin);
    else if (body.action === "signout") await signOut();
    else throw new AppError("Unknown action.", 404);
    return { ok: true };
  });
