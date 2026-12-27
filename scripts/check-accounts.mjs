// Accounts and the handshake, with no AI calls. Build first: DIST_DIR=.next-check npm run build
import { SAMPLE, browser, check, runGroups, startApp } from "./lib/server.mjs";

const join = (b, name, phone, pin = "482915") => b.post("/api/account", { action: "register", name, phone, pin });

async function handshake() {
  let app = await startApp();
  const a = browser(app.base);
  await join(a, "Vedant", "+91 98765 43210");
  const id = (await a.post("/api/deals", { chat: SAMPLE })).data.id;
  app.stop();
  app.editDb((db) => (db.deals[id].sample = false)); // now it behaves like a real deal between two people
  app = await startApp({}, app.dir);
  a.base = app.base;
  const url = `/api/deals/${id}`;
  const [w, x, y] = [browser(app.base), browser(app.base), browser(app.base)];
  await Promise.all([join(w, "Akshat", "9123456780"), join(x, "Stranger", "9123456781"), join(y, "Second", "9123456782")]);

  check("Signed in after a restart, deal is listed", (await a.get("/api/account")).data.deals[0]?.id === id);
  check("Money can't be held before a side is chosen", (await a.post(`${url}/fund`, { as: "payer" })).status === 409);
  let r = await a.post(`${url}/side`, { as: "payer" });
  check("Choosing a side keeps only that side", r.data?.sides?.join() === "payer" && r.data.payer === "Vedant", r);
  const invite = r.data.invite.url;
  check("The invite uses the network address, not localhost", /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+\/join\//.test(invite) && !invite.includes("127.0.0.1"), invite);
  const token = invite.split("/join/")[1];
  check("Money can't be held before the other person joins", (await a.post(`${url}/fund`, { as: "payer" })).status === 409);

  const guest = browser(app.base);
  r = await guest.get(`/api/join/${token}`);
  check("The invite shows the terms, but no chat or phone number", r.data?.parts?.length === 2 && !JSON.stringify(r.data).match(/9876543210|"chat"/), r);
  check("Joining needs an account", (await guest.post(`/api/join/${token}`, {})).status === 401);
  check("You can't join your own deal", (await a.post(`/api/join/${token}`, {})).status === 409);
  const both = await Promise.all([w, y].map((b) => b.post(`/api/join/${token}`, {})));
  check("Two people joining at once: only one gets in", both.map((b) => b.status).sort().join() === "200,404", both);
  const worker = both[0].status === 200 ? w : y;
  check("The invite works only once", (await x.post(`/api/join/${token}`, {})).status === 404);

  r = await x.get(url);
  const acts = await Promise.all(["fund", "submit", "decide", "late", "side"].map((act) => x.post(`${url}/${act}`, { as: "payer", partId: "x" })));
  check("A third person can't open or change the deal", r.status === 404 && acts.every((t) => t.status === 404), acts);
  check("The worker can't hold the money, even claiming to be the payer", (await worker.post(`${url}/fund`, { as: "payer" })).status === 403);
  const mine = (await a.get(url)).data;
  check("Each person sees the other's number", mine.contact?.phone.startsWith("912345678") && (await worker.get(url)).data.contact?.phone === "9876543210", mine.contact);
  check("No PIN, key or account id is ever sent out", !/pinHash|salt|accountId|payerKey|workerKey|"token"/.test(JSON.stringify([mine, (await a.get("/api/account")).data])));

  r = await a.post(`${url}/fund`, { as: "payer" });
  check("After both agree, the payer can hold the money", r.data?.parts?.every((p) => p.status === "HELD"), r);
  check("The payer can't submit work", (await a.post(`${url}/submit`, { as: "worker", partId: r.data.parts[0].id, link: "/demo-site/1" })).status === 403);
  check("Make it late is refused on real deals", (await a.post(`${url}/late`, { as: "payer" })).status === 403);
  const [p1, p2] = r.data.parts;
  await worker.post(`${url}/submit`, { as: "worker", partId: p1.id, link: "/demo-site/1" });
  await worker.post(`${url}/submit`, { as: "worker", partId: p2.id, link: "/demo-site/2" });
  r = await a.get(url);
  check("Two phones finish the deal: both parts paid", r.data.parts.every((p) => p.status === "PAID"), r);
  check("Both lists say finished", (await a.get("/api/account")).data.deals[0].next === "This deal is finished" && (await worker.get("/api/account")).data.deals[0].next === "This deal is finished");
  app.stop();
  app.clean();
}

/** Sending a deal to a mobile number, and saying no to one. */
async function byNumber() {
  let app = await startApp();
  const a = browser(app.base);
  await join(a, "Vedant", "9876543210");
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await a.post("/api/deals", { chat: SAMPLE })).data.id);
  app.stop();
  app.editDb((db) => ids.forEach((id) => (db.deals[id].sample = false)));
  app = await startApp({}, app.dir);
  a.base = app.base;
  const [w, x] = [browser(app.base), browser(app.base)];
  await Promise.all([join(w, "Akshat", "9123456780"), join(x, "Stranger", "9123456781")]);
  for (const id of ids) await a.post(`/api/deals/${id}/side`, { as: "payer" });
  const [one, two, three] = ids.map((id) => `/api/deals/${id}`);

  let r = await a.post(`${one}/invite`, { as: "payer", phone: "9876543210" });
  check("You can't send a deal to your own number", r.status === 400, r);
  check("A stranger can't send your deal on", (await x.post(`${one}/invite`, { as: "payer", phone: "9123456781" })).status === 404);
  check("A bad number is refused", (await a.post(`${one}/invite`, { as: "payer", phone: "12345" })).status === 400);
  r = await a.post(`${one}/invite`, { as: "payer", phone: "+91 91234 56780" });
  check("Sending to a registered number says they are on the app", r.data?.invite?.registered === true && r.data.invite.phone === "9123456780", r);
  let list = (await w.get("/api/account")).data;
  check("The deal shows up for that number, and nobody else", list.incoming.length === 1 && list.incoming[0].from === "Vedant" && (await x.get("/api/account")).data.incoming.length === 0, list);
  const token = list.incoming[0].token;
  check("Someone with the link but another number can't take it", (await x.post(`/api/join/${token}`, {})).status === 403 && (await x.post(`/api/join/${token}`, { decline: true })).status === 403);
  check("The right number can agree", (await w.post(`/api/join/${token}`, {})).status === 200 && (await a.get(one)).data.bothAgreed);
  check("Afterwards they are in each other's contacts", (await a.get("/api/account")).data.contacts[0]?.phone === "9123456780");

  await a.post(`${two}/invite`, { as: "payer", phone: "9123456780" });
  const no = (await w.get("/api/account")).data.incoming[0].token;
  r = await w.post(`/api/join/${no}`, { decline: true });
  const closed = (await a.get(two)).data;
  check("Saying no closes the deal, and the payer sees it", r.data?.declined && closed.declinedBy === "Akshat" && !closed.invite, closed);
  check("After a no, nobody can join or hold money", (await w.post(`/api/join/${no}`, {})).status === 404 && (await a.post(`${two}/fund`, { as: "payer" })).status === 409);
  r = await a.post(`${three}/invite`, { as: "payer", phone: "9000000009" });
  check("An unregistered number is reported as not on the app yet", r.data?.invite?.registered === false, r);
  const late = browser(app.base);
  await join(late, "Yash", "9000000009");
  check("...and the deal is waiting when they register", (await late.get("/api/account")).data.incoming.length === 1);
  app.stop();
  app.clean();
}

async function signIn() {
  const app = await startApp();
  const a = browser(app.base);
  const guestDeal = (await a.post("/api/deals", { chat: SAMPLE })).data.id;
  const old = a.cookie();
  check("Registering works", (await join(a, "Yash", "9000000001")).status === 200);
  check("A deal made before registering comes along", (await a.get("/api/account")).data.deals[0]?.id === guestDeal);
  check("The old session stops working after signing in", (await fetch(app.base + `/api/deals/${guestDeal}`, { headers: { cookie: old } })).status === 404);
  check("The same number can't register twice", (await join(browser(app.base), "Fake Yash", "09000000001")).status === 409);
  const bad = await Promise.all([["", "9000000002", "123456"], ["A", "12345", "123456"], ["A", "9000000002", "12345"], ["A", "9000000002", "abcdef"]].map(([n, p, k]) => join(browser(app.base), n, p, k)));
  check("Missing name, bad number and bad PIN are refused", bad.every((r) => r.status === 400), bad);
  check("A real chat needs an account", (await browser(app.base).post("/api/deals", { chat: "A: 500 for a logo\nB: ok" })).status === 401);

  await a.post("/api/account", { action: "signout" });
  check("After signing out the deal can't be opened", (await a.get(`/api/deals/${guestDeal}`)).status === 404);
  const signin = (b, pin) => b.post("/api/account", { action: "signin", phone: "9000000001", pin });
  check("Signing in on another phone shows the same deals", (await signin(a, "482915")).status === 200 && (await a.get("/api/account")).data.deals.length === 1);
  const tries = await Promise.all(Array.from({ length: 12 }, (_, i) => signin(browser(app.base), String(100000 + i))));
  check("12 wrong PINs at once: at most 5 are even checked", tries.filter((t) => t.status === 401).length === 5 && tries.filter((t) => t.status === 429).length === 7, tries.map((t) => t.status));
  check("Then even the right PIN has to wait", (await signin(browser(app.base), "482915")).status === 429);
  check("Someone already signed in isn't affected", !!(await a.get("/api/account")).data.me);
  check("PINs are not stored readably", !JSON.stringify(app.db()).includes("482915"));
  app.stop();
  app.clean();
}

await runGroups([handshake, byNumber, signIn]);
