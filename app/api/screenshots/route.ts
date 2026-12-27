import { readScreenshots } from "@/lib/ai";
import { answer, readBody } from "@/lib/api";
import { LIMITS } from "@/lib/config";
import { readImage } from "@/lib/evidence";
import { requirePerson } from "@/lib/session";
import { AppError } from "@/lib/types";

/** Screenshots are read and forgotten. They are never saved. */
export const POST = (req: Request) =>
  answer(async () => {
    const person = await requirePerson();
    const { images } = await readBody(req, 12_000_000);
    if (!Array.isArray(images) || !images.length || images.length > LIMITS.screenshots)
      throw new AppError(`Please choose up to ${LIMITS.screenshots} screenshots.`);
    const chat = await readScreenshots(images.map(readImage), person.name);
    if (!chat) throw new AppError("We couldn't find a chat in those screenshots.", 422);
    return { chat };
  });
