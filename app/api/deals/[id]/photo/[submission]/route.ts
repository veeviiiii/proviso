import { answer } from "@/lib/api";
import { viewPhoto } from "@/lib/engine";
import { keysFor } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; submission: string }> }) {
  const { id, submission } = await params;
  let photo: Awaited<ReturnType<typeof viewPhoto>> | undefined;
  const problem = await answer(async () => {
    await keysFor(id); // only the two people in the deal
    photo = await viewPhoto(id, submission);
    return null;
  });
  if (!photo) return problem;
  return new Response(new Uint8Array(photo.bytes), {
    headers: { "content-type": photo.mimeType, "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
  });
}
