import { AppError } from "./types";

/** Runs a route and turns any error into a plain-words JSON answer. */
export async function answer(fn: () => Promise<unknown>) {
  try {
    return Response.json(await fn(), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
}

/** Only JSON is accepted, which also stops other websites from posting forms here. */
export async function readBody(req: Request, maxBytes = 100_000): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.includes("application/json")) throw new AppError("Unexpected request.", 415);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of (req.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > maxBytes) throw new AppError("That is too big to send.", 413);
    chunks.push(chunk);
  }
  let body: unknown = null;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {}
  if (!body || typeof body !== "object") throw new AppError("Unexpected request.");
  return body as Record<string, unknown>;
}
