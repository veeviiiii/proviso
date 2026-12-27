// Drives the built app through its real API. Build first: DIST_DIR=.next-check npm run build. Then: node scripts/check.mjs
import { pathToFileURL } from "node:url";
import Stripe from "stripe";
import { SAMPLE, browser, check, runGroups, startApp } from "./lib/server.mjs";

process.loadEnvFile(".env.local");
const stripeKey = process.env.STRIPE_SECRET_KEY;
const makeDeal = async (b) => (await b.post("/api/deals", { chat: SAMPLE })).data.id;

async function sampleFlow() {
  const app = await startApp();
  const b = browser(app.base);
  const id = await makeDeal(b);
  const url = `/api/deals/${id}`;
  let deal = (await b.get(url)).data;
  const [p1, p2] = deal.parts.map((p) => p.id);
  check("Sample chat gives two parts: Rs 2,000 and Rs 3,000", deal.parts.map((p) => p.amountPaise).join() === "200000,300000", deal.parts);
  check("Both quotes are found in the chat", deal.parts.every((p) => p.quoteFound), deal.parts);
  const raw = JSON.stringify(deal);
  const saved = app.db().deals[id];
  check("Read API never returns the keys", !raw.includes(saved.payerKey) && !raw.includes(saved.workerKey) && !/payerKey|workerKey/.test(raw));
  check("Someone else can't open the deal", (await browser(app.base).get(url)).status === 404);

  let r = await b.post(`${url}/submit`, { as: "worker", partId: p1, link: "/demo-site/1" });
  check("Work can't be submitted before money is held", r.status === 409, r);
  r = await b.post(`${url}/fund`, { as: "worker" });
  check("The worker's key can't fund the deal", r.status === 403, r);
  r = await b.post(`${url}/fund`, { as: "payer" });
  check("Payer funds: both parts held, holds marked sim_", r.data?.parts?.every((p) => p.status === "HELD" && p.holdId.startsWith("sim_")), r);
  check("Funding twice is refused", (await b.post(`${url}/fund`, { as: "payer" })).status === 409);
  r = await b.post(`${url}/submit`, { as: "payer", partId: p1, link: "/demo-site/1" });
  check("The payer's key can't submit work", r.status === 403, r);

  const bad = ["http://localhost", "http://192.168.1.1", "http://127.0.0.1:" + app.port + "/demo-site/2", "http://[::1]/", "http://2130706433/", "http://[::ffff:10.0.0.1]/", "http://169.254.169.254/", "file:///c:/windows/win.ini", "http://127.0.0.1.nip.io/"];
  for (const link of bad) {
    r = await b.post(`${url}/submit`, { as: "worker", partId: p1, link });
    check(`Refused as evidence: ${link}`, r.status === 400 && /public web page/.test(r.error), r);
  }
  deal = (await b.get(url)).data;
  check("After refused links the money is still held", deal.parts[0].status === "HELD", deal.parts[0]);

  r = await b.post(`${url}/submit`, { as: "worker", partId: p2, link: "/demo-site/1" });
  check("/demo-site/1 fails part 2, form missing, money held", r.data?.parts[1].status === "HELD" && /form/i.test(r.data.parts[1].verdict.missing), r);
  const twice = await Promise.all([1, 2].map(() => b.post(`${url}/submit`, { as: "worker", partId: p1, link: "/demo-site/1" })));
  check("Submitting twice at once: one accepted, one refused", twice.map((t) => t.status).sort().join() === "200,409", twice);
  deal = (await b.get(url)).data;
  check("/demo-site/1 pays part 1: Rs 2,000", deal.parts[0].status === "PAID" && deal.parts[0].paidPaise === 200000, deal.parts[0]);
  r = await b.post(`${url}/submit`, { as: "worker", partId: p1, link: "/demo-site/1" });
  check("A paid part can't be submitted again", r.status === 409, r);
  r = await b.post(`${url}/submit`, { as: "worker", partId: p2, link: "/demo-site/2", amount: 1, amountPaise: 1 });
  check("/demo-site/2 on time pays Rs 3,000, and amounts sent by the browser are ignored", r.data?.parts[1].paidPaise === 300000, r);
  const signedIn = browser(app.base);
  await signedIn.register("Tester");
  r = await signedIn.post("/api/deals", { chat: "hello" });
  check("Another chat in sample mode gets a clear message", r.status === 503 && /sample chat/.test(r.error), r);

  const late = await makeDeal(b);
  const lateUrl = `/api/deals/${late}`;
  await b.post(`${lateUrl}/fund`, { as: "payer" });
  check("The worker can't use Make it late", (await b.post(`${lateUrl}/late`, { as: "worker" })).status === 403);
  r = await b.post(`${lateUrl}/late`, { as: "payer" });
  r = await b.post(`${lateUrl}/submit`, { as: "worker", partId: r.data.parts[1].id, link: "/demo-site/2" });
  check("Make it late: Rs 3,000 part pays Rs 2,400", r.data?.parts[1].paidPaise === 240000, r);
  r = await b.post(`${lateUrl}/submit`, { as: "worker", partId: r.data.parts[0].id, photo: "data:image/png;base64,aGVsbG8=" });
  check("A file that isn't a photo is refused", r.status === 400 && /photo/.test(r.error), r);
  r = await b.post(`${lateUrl}/submit`, { as: "worker", partId: "x", photo: "A".repeat(6_100_000) });
  check("A huge upload is refused", r.status === 413, r);
  app.stop();
  app.clean();
}

async function lateAndRestart() {
  let app = await startApp();
  const b = browser(app.base);
  const id = await makeDeal(b);
  await b.post(`/api/deals/${id}/fund`, { as: "payer" });
  app.stop();
  app.editDb((db) => {
    db.deals[id].parts[1].dueAt = new Date(Date.now() - 3600_000).toISOString();
    db.deals[id].parts[1].status = "CHECKING";
    db.deals[id].parts[0].status = "ASK";
    db.deals[id].parts[0].submission = { id: "x", link: "/demo-site/1", note: "", at: new Date().toISOString(), step: "" };
  });
  const again = await startApp({}, app.dir);
  const c = { get: (u) => fetch(again.base + u, { headers: { cookie: b.cookie() } }).then(async (r) => ({ status: r.status, data: await r.json() })), post: (u, body) => fetch(again.base + u, { method: "POST", headers: { cookie: b.cookie(), "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, data: await r.json() })) };
  let deal = (await c.get(`/api/deals/${id}`)).data;
  check("Deal survives a restart, and an interrupted check goes back to held", deal.parts?.[1].status === "HELD", deal);
  let r = await c.post(`/api/deals/${id}/submit`, { as: "worker", partId: deal.parts[1].id, link: "/demo-site/2" });
  check("/demo-site/2 late pays Rs 2,400", r.data.parts?.[1].paidPaise === 240000 && r.data.parts[1].late, r);
  r = await c.post(`/api/deals/${id}/decide`, { as: "worker", partId: deal.parts[0].id, decision: "pay" });
  check("The worker can't decide when the AI is unsure", r.status === 403, r);
  r = await c.post(`/api/deals/${id}/decide`, { as: "payer", partId: deal.parts[0].id, decision: "pay" });
  check("The payer can pay when the AI is unsure", r.data.parts?.[0].status === "PAID", r);
  again.stop();
  again.clean();
}

async function realStripe() {
  if (!stripeKey) return check("Real Stripe (no key)", false);
  const app = await startApp({ STRIPE_SECRET_KEY: stripeKey, STRIPE_PAGE: "off" });
  const b = browser(app.base);
  const id = await makeDeal(b);
  let r = await b.post(`/api/deals/${id}/fund`, { as: "payer" });
  check("Stripe: two real test holds", r.data?.parts?.every((p) => p.holdId?.startsWith("pi_")), r);
  const [p1, p2] = r.data.parts;
  r = await b.post(`/api/deals/${id}/submit`, { as: "worker", partId: p1.id, link: "/demo-site/1" });
  const stripe = new Stripe(stripeKey);
  const [a, c] = await Promise.all([stripe.paymentIntents.retrieve(p1.holdId), stripe.paymentIntents.retrieve(p2.holdId)]);
  check("Stripe itself says part 1 is paid Rs 2,000 and part 2 is still held", a.status === "succeeded" && a.amount_received === 200000 && c.status === "requires_capture", [a.status, c.status]);
  await stripe.paymentIntents.cancel(p2.holdId);
  r = await b.post(`/api/deals/${id}/submit`, { as: "worker", partId: p2.id, link: "/demo-site/2" });
  check("If a hold ended at Stripe, nothing is marked paid", r.data?.parts[1].status === "RELEASED", r);
  app.stop();
  app.clean();
}

async function oneHoldFails() {
  const app = await startApp({ STRIPE_SECRET_KEY: stripeKey, STRIPE_PAGE: "off", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/decline-one.mjs").href });
  const b = browser(app.base);
  const id = await makeDeal(b);
  const since = Math.floor(Date.now() / 1000) - 5;
  const r = await b.post(`/api/deals/${id}/fund`, { as: "payer" });
  const deal = (await b.get(`/api/deals/${id}`)).data;
  check("One hold fails: funding refused, both parts stay draft", r.status === 402 && deal.parts.every((p) => p.status === "DRAFT"), r);
  const list = await new Stripe(stripeKey).paymentIntents.list({ created: { gte: since }, limit: 20 });
  const mine = list.data.filter((p) => p.last_payment_error || p.status === "canceled");
  check("The other hold was cancelled at Stripe", mine.some((p) => p.amount === 200000 && p.status === "canceled"), list.data.map((p) => [p.amount, p.status]));
  app.stop();
  app.clean();
}

async function redirect() {
  // example.com is answered inside the test app with a redirect to a private address.
  const app = await startApp({ NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-redirect.mjs").href });
  const b = browser(app.base);
  const id = await makeDeal(b);
  const deal = (await b.post(`/api/deals/${id}/fund`, { as: "payer" })).data;
  const r = await b.post(`/api/deals/${id}/submit`, { as: "worker", partId: deal.parts[0].id, link: "http://example.com/" });
  check("A public link that redirects to a private address is refused", /public web page/.test(r.error) && app.log().includes("fake redirect sent"), r);
  app.stop();
  app.clean();
}

await runGroups([redirect, sampleFlow, lateAndRestart, realStripe, oneHoldFails]);
