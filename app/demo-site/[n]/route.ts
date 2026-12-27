import { demoOrderDone, demoPages } from "@/lib/demo-site";

const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
type Ctx = { params: Promise<{ n: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const page = demoPages[`/demo-site/${(await params).n}`];
  return page ? html(page) : html("Not found", 404);
}

export async function POST(_: Request, { params }: Ctx) {
  return (await params).n === "2" ? html(demoOrderDone) : html("Not found", 404);
}
