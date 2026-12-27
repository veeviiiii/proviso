// Holds money through Stripe's own page in a real browser, with Stripe's published test card. Needs a test key.
import Stripe from "stripe";
import { pathToFileURL } from "node:url";
import { openTab, sleep } from "./lib/edge.mjs";
import { check, runGroups, startApp } from "./lib/server.mjs";

const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
if (!key || key.includes("_live_")) throw new Error("This check needs a Stripe test key.");
const stripe = new Stripe(key);
const flags = ["--lang=en-IN"];
/** Stripe draws its form in frames that a page can't look into, so this waits for a tall one and then clicks where a person would. */
async function atStripe(t) {
  const end = Date.now() + 60_000;
  while (!(await t.run("return location.hostname==='checkout.stripe.com' && [...document.querySelectorAll('iframe')].some(f=>f.offsetHeight>300)").catch(() => false))) {
    if (Date.now() > end) throw new Error("Stripe's page did not open");
    await sleep(300);
  }
  await sleep(4000);
}
const api = (t, url, body) => t.run(`const r=await fetch(${JSON.stringify(url)},{method:'POST',headers:{'content-type':'application/json'},body:${JSON.stringify(JSON.stringify(body))}}); return {status:r.status,data:await r.json()}`);
const photo = (t, name) => process.env.PICS && t.photo(`${process.env.PICS}/${name}.png`);

async function click(t, x, y) {
  for (const type of ["mousePressed", "mouseReleased"]) await t.ask("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  await sleep(700);
}
/** The places are for a window of 1280 by 900. */
async function pay(t, name) {
  for (const [x, y, text] of [[900, 200, "payer@example.com"], [830, 366, "4242424242424242"], [800, 405, "1234"], [975, 405, "123"], [900, 472, "Test Payer"], [900, 200, "payer@example.com"]]) {
    await click(t, x, y);
    // The form can swallow the first box typed into, so the email goes in twice, each time replacing what is there.
    await t.ask("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2, commands: ["selectAll"] });
    await t.ask("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", windowsVirtualKeyCode: 65, modifiers: 2 });
    for (const c of text) await t.ask("Input.dispatchKeyEvent", { type: "char", text: c });
    await sleep(300);
  }
  await photo(t, name);
  // Enter, not the button: the button's place depends on the deal.
  await t.ask("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
  await t.ask("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
}
const home = async (t, base) => {
  const end = Date.now() + 45_000;
  while ((await t.run("return location.origin").catch(() => "")) !== base) {
    if (Date.now() > end) throw (await photo(t, "stuck"), new Error("Stripe did not send them back"));
    await sleep(300);
  }
};
async function sampleDeal(t) {
  await t.click("Try a sample deal");
  await t.click("Make it run");
  await t.click("Hold the money");
  await t.see("Agree and hold ₹5,000");
  return (await t.path()).split("/")[2];
}

/** Two parts: go to Stripe, come back without paying, go again, pay, and see the work start. */
async function wholeWay() {
  const app = await startApp({ STRIPE_SECRET_KEY: key });
  const t = await openTab({ url: app.base, width: 1280, height: 900, flags });
  const deal = (id) => app.db().deals[id];
  try {
    const id = await sampleDeal(t);
    await photo(t, "agree");
    await t.click("Agree and hold ₹5,000");
    await atStripe(t);
    const words = await t.run("return document.body.innerText");
    check("'Agree and hold' opens Stripe's own page with the whole amount", /5,000/.test(words) && /2,000/.test(words) && /3,000/.test(words), words.slice(0, 400));
    check("Nothing is held just by opening the page", deal(id).parts.every((p) => p.status === "DRAFT"));
    const page = deal(id).page;

    await t.ask("Page.navigate", { url: `${app.base}/deal/${id}/agree?stripe=back` });
    await t.see("Nothing is held yet");
    const early = await api(t, `/api/deals/${id}/fund`, { as: "payer", returned: true });
    check("Saying 'I paid' without paying starts nothing", early.status === 409 && deal(id).parts.every((p) => p.status === "DRAFT"), early);
    check("The browser is never told Stripe's page id", !JSON.stringify(await t.run(`return (await fetch('/api/deals/${id}')).json()`)).includes(page));
    await t.click("Agree and hold ₹5,000");
    await atStripe(t);
    check("Going back and trying again uses the same page, so nobody pays twice", deal(id).page === page);

    await pay(t, "stripe-filled");
    await home(t, app.base);
    await t.see("₹5,000 is held", 30_000);
    await sleep(500);
    await photo(t, "back");
    const [p1, p2] = deal(id).parts;
    const holds = await Promise.all([p1, p2].map((p) => stripe.paymentIntents.retrieve(p.holdId)));
    check("Each part has its own hold at Stripe", p1.holdId !== p2.holdId && holds.every((h, i) => h.status === "requires_capture" && h.amount_capturable === [200000, 300000][i]), holds.map((h) => [h.status, h.amount]));
    const whole = (await stripe.checkout.sessions.retrieve(page, { expand: ["payment_intent"] })).payment_intent;
    check("The first hold is let go, so the money isn't held twice", whole.status === "canceled" && !deal(id).strayHolds.length, whole.status);
    check("Holding twice is refused", (await api(t, `/api/deals/${id}/fund`, { as: "payer" })).status === 409);

    const sent = await api(t, `/api/deals/${id}/submit`, { as: "worker", partId: p1.id, link: "/demo-site/1" });
    const [paid, kept] = await Promise.all([p1, p2].map((p) => stripe.paymentIntents.retrieve(p.holdId)));
    check("The work can start: part 1 is checked and paid, part 2 stays held", sent.data.parts[0].status === "PAID" && paid.amount_received === 200000 && kept.status === "requires_capture", [paid.status, kept.status]);
    await stripe.paymentIntents.cancel(p2.holdId);
    check("No script errors", !t.errors.length, t.errors);
  } finally {
    t.close();
  }
  app.stop();
  app.clean();
}

/** One part, started by voice, and paid in a page the person closed too early. */
async function onePartByVoice() {
  let app = await startApp({ STRIPE_SECRET_KEY: key });
  const t = await openTab({ url: app.base, width: 1280, height: 900, flags });
  const deal = (id) => app.db().deals[id];
  try {
    const id = await sampleDeal(t);
    app.stop(); // the app keeps deals in memory, so it is restarted to see the change
    app.editDb((db) => db.deals[id].parts.splice(1));
    app = await startApp({ STRIPE_SECRET_KEY: key }, app.dir);
    await t.ask("Page.navigate", { url: `${app.base}/deal/${id}/agree` });
    await t.see("Agree and hold ₹2,000");
    const asked = await api(t, "/api/voice", { text: "hold the money", path: `/deal/${id}/agree` });
    const reply = await api(t, "/api/voice/confirm", { id: asked.data.card.id, answer: "yes" });
    check("A spoken yes also leads to Stripe's page", /^https:\/\/checkout\.stripe\.com\//.test(reply.data.leave ?? "") && deal(id).parts[0].status === "DRAFT", reply);
    await t.ask("Page.navigate", { url: reply.data.leave });
    await atStripe(t);
    const page = deal(id).page;
    await pay(t, "stripe-filled");
    // Leave before Stripe sends them back, as if the tab was closed.
    for (let i = 0; i < 60 && (await stripe.checkout.sessions.retrieve(page)).status !== "complete"; i++) await sleep(700);
    await t.ask("Page.navigate", { url: `${app.base}/deal/${id}/agree` });
    await t.until("the deal", "/is held|Agree and hold/.test(document.body.innerText)", 20_000);
    if (deal(id).parts[0].status === "DRAFT") await t.click("Agree and hold ₹2,000");
    await t.until("the hold", "/₹2,000 is held/.test(document.body.innerText) || !location.pathname.endsWith('/agree')", 30_000);
    const [p] = deal(id).parts;
    const pi = (await stripe.checkout.sessions.retrieve(page)).payment_intent;
    check("Closing Stripe's page after paying loses nothing: one hold, never two", p.status === "HELD" && p.holdId === pi, [p.status, p.holdId, pi]);
    await stripe.paymentIntents.cancel(p.holdId);
  } finally {
    t.close();
  }
  app.stop();
  app.clean();
}

/** Paid on Stripe's page, but one of the two part holds is refused afterwards. */
async function oneRefused() {
  const app = await startApp({ STRIPE_SECRET_KEY: key, NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/decline-one.mjs").href });
  const t = await openTab({ url: app.base, width: 1280, height: 900, flags });
  try {
    const id = await sampleDeal(t);
    await t.click("Agree and hold ₹5,000");
    await atStripe(t);
    const page = app.db().deals[id].page;
    await pay(t, "stripe-filled");
    await home(t, app.base);
    await t.see("No money is held", 30_000);
    const whole = (await stripe.checkout.sessions.retrieve(page, { expand: ["payment_intent"] })).payment_intent;
    const mine = (await stripe.paymentIntents.list({ customer: whole.customer, limit: 10 })).data;
    const now = app.db().deals[id];
    check("If one part can't be held, nothing stays held and nothing starts", now.parts.every((p) => p.status === "DRAFT") && !now.page && mine.length >= 2 && mine.every((p) => p.status !== "requires_capture"), mine.map((p) => [p.amount, p.status]));
  } finally {
    t.close();
  }
  app.stop();
  app.clean();
}

// One after another: Stripe's page is heavy, and typing goes astray when several load at once. Add a name to run only that one.
const only = process.argv[2];
await runGroups([async function stripePage() {
  for (const group of [wholeWay, onePartByVoice, oneRefused]) if (!only || group.name === only) await group();
}]);
