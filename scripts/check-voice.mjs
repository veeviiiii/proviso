// Voice rules, with fake AI answers. Add "real" to also send spoken audio to Gemini (Windows only, about 14 calls).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { browser, check, runGroups, startApp } from "./lib/server.mjs";

// Half a second of sound, then half a second of quiet, so it counts as speech.
const loudThenQuiet = Buffer.alloc(33_000);
for (let i = 0; i < 8_000; i++) loudThenQuiet.writeInt16LE(i % 40 < 20 ? 6000 : -6000, i * 2);

const wav = (answer) => {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.write("WAVE", 8);
  return Buffer.concat([head, Buffer.from(JSON.stringify(answer) + "\0"), loudThenQuiet]).toString("base64");
};
const words = (heard) => wav({ clear_speech: true, heard });
const cmd = (action, heard = "something", deal = 0, part = 0) => wav({ heard, action, deal, part });

async function rules() {
  // The rate limit is real, so each group of checks gets its own app.
  const app = await startApp({ GEMINI_API_KEY: "fake", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-gemini.mjs").href });
  const [me, akshat, stranger] = [browser(app.base), browser(app.base), browser(app.base)];
  await Promise.all([me.register("Vedant"), akshat.register("Akshat"), stranger.register("Stranger")]);
  const plan = (o) => "=>" + JSON.stringify({ problem: "", title: "Poster", payer: "Vedant", worker: "Akshat", parts: [{ title: "Poster", requirement: "A poster", quote: "x", amount_rupees: 6000, due_at: "", late_percent: 0 }], ...o });

  let r = await me.post("/api/voice", { audio: cmd("new_deal", "Pay Akshat 6000 for a poster " + plan()) });
  check("A spoken deal is shown first, not made", r.data?.kind === "card" && (await me.get("/api/account")).data.deals.length === 0, r);
  r = await me.post("/api/voice/confirm", { id: r.data.card.id, audio: words("haan") });
  const id = r.data?.goto?.split("/").pop();
  const url = `/api/deals/${id}`;
  let deal = (await me.get(url)).data;
  check("After 'haan' the deal is made: speaker pays, Akshat works", deal?.sides?.join() === "payer" && deal.worker === "Akshat" && deal.parts[0].amountPaise === 600000 && deal.parts[0].status === "DRAFT", r);
  r = await me.post("/api/voice", { audio: cmd("hold_money", "hold the money"), dealId: id });
  check("Voice can't hold money before the other person joins", r.data.kind === "say" && /join/.test(r.data.say), r);
  await akshat.post(`/api/join/${deal.invite.url.split("/join/")[1]}`, {});

  r = await akshat.post("/api/voice", { audio: cmd("hold_money"), dealId: id });
  check("The worker can't hold money by voice", r.data.kind === "say" && /Only Vedant/.test(r.data.say), r);
  r = await me.post("/api/voice", { audio: cmd("hold_money", "hold the money"), dealId: id });
  const card = r.data.card;
  check("The card says the exact amount and name", r.data.say === "Hold 6,000 rupees for Akshat. Are you sure? Say yes or no.", r);
  check("Nothing is held before the yes", (await me.get(url)).data.parts[0].status === "DRAFT");
  r = await stranger.post("/api/voice/confirm", { id: card.id, answer: "yes" });
  check("Someone else can't answer your question", /closed/.test(r.data.say) && (await me.get(url)).data.parts[0].status === "DRAFT", r);
  app.stop();
  app.clean();
}

async function yesNo() {
  const app = await startApp({ GEMINI_API_KEY: "fake", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-gemini.mjs").href });
  const held = async (b, id) => (await b.get(`/api/deals/${id}`)).data.parts[0].status === "HELD";
  const b = browser(app.base);
  await b.register("Vedant");
  const plan = "=>" + JSON.stringify({ problem: "", title: "Poster", payer: "Vedant", worker: "Akshat", parts: [{ title: "Poster", requirement: "A poster", quote: "x", amount_rupees: 6000, due_at: "", late_percent: 0 }] });
  const id = (await b.post("/api/deals", { chat: "Vedant: 6000 " + plan })).data.id;
  const w = browser(app.base);
  await w.register("Akshat");
  await w.post(`/api/join/${(await b.get(`/api/deals/${id}`)).data.invite.url.split("/join/")[1]}`, {});
  const ask = async () => (await b.post("/api/voice", { audio: cmd("hold_money"), dealId: id })).data.card.id;

  let card = await ask();
  for (const s of ["yes, but make it 5000", "", "yes no", "yes yes hold on wait"]) {
    const r = await b.post("/api/voice/confirm", { id: card, audio: words(s) });
    check(`"${s}" is not a yes`, r.data.kind === "unclear" && !(await held(b, id)), r);
  }
  let r = await b.post("/api/voice/confirm", { id: card, audio: words("Nahi.") });
  check("'Nahi' cancels and closes the question", /didn't do anything/.test(r.data.say) && /closed/.test((await b.post("/api/voice/confirm", { id: card, answer: "yes" })).data.say) && !(await held(b, id)), r);
  card = await ask();
  const both = await Promise.all([1, 2].map(() => b.post("/api/voice/confirm", { id: card, audio: words("Yes!") })));
  check("Two yeses at once act only once", both.filter((x) => /The money is held/.test(x.data.say)).length === 1 && both.some((x) => /closed/.test(x.data.say)) && (await held(b, id)), both);
  app.stop();
  app.clean();
}

async function managing() {
  const app = await startApp({ GEMINI_API_KEY: "fake", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-gemini.mjs").href });
  const b = browser(app.base);
  await b.register("Vedant");
  const requirement = "Customers can send an order using a form on the website.";
  const plan = "=>" + JSON.stringify({ problem: "", title: "Shop site", payer: "Rahul", worker: "Vee", parts: [1, 2].map((n) => ({ title: "Part " + n, requirement, quote: "2000", amount_rupees: n * 1000, due_at: "", late_percent: 0 })) });
  // Made as a normal deal with an unknown name, then turned into a one-person deal so one browser plays both sides.
  const id = (await b.post("/api/deals", { chat: "Rahul: 2000 " + plan })).data.id;
  app.stop();
  app.editDb((db) => {
    const d = db.deals[id];
    d.sample = true;
    d.payMode = "simulated";
    d.parts.forEach((p) => Object.assign(p, { status: "HELD", holdId: "sim_x" }));
    Object.assign(d.parts[0], { status: "ASK", submission: { id: "s", link: "/demo-site/1", note: "", at: new Date().toISOString(), step: "" }, verdict: { verdict: "unsure", reason: "Hard to tell.", missing: "" } });
  });
  const app2 = await startApp({ GEMINI_API_KEY: "fake", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-gemini.mjs").href }, app.dir);
  b.base = app2.base;
  const url = `/api/deals/${id}`;
  let r = await b.post("/api/voice", { audio: cmd("status", "what is happening"), dealId: id });
  check("Status is answered from our own records", /Part 1.*isn't sure.*Part 2.*2,000 rupees held.*decide on a part/.test(r.data.say), r);
  r = await b.post("/api/voice", { audio: cmd("pay_part", "pay part 2", 1, 2), dealId: id });
  check("Voice can't pay a part that hasn't been checked", r.data.kind === "say" && /only decide when/.test(r.data.say), r);
  r = await b.post("/api/voice", { audio: cmd("submit_work", "submit this"), dealId: id, drafts: {} });
  check("Submit with an empty box asks for a link or photo", /add a link or a photo/.test(r.data.say), r);
  const p2 = (await b.get(url)).data.parts[1].id;
  r = await b.post("/api/voice", { audio: cmd("submit_work", "submit this"), dealId: id, drafts: { [p2]: { link: "http://localhost/x" } } });
  check("Submit card names the link", r.data.card?.text === "Submit http://localhost/x for part 2, Part 2.", r);
  r = await b.post("/api/voice/confirm", { id: r.data.card.id, answer: "yes", work: { link: "/demo-site/2" } });
  check("Voice uses the link that was confirmed, and unsafe links are still refused", /public web page/.test(r.data.say), r);
  r = await b.post("/api/voice", { audio: cmd("pay_part", "pay for part 1", 1, 1), dealId: id });
  check("When the AI was unsure, the payer can pay by voice", r.data.card?.text === "Pay 1,000 rupees to Vee for Part 1.", r);
  r = await b.post("/api/voice/confirm", { id: r.data.card.id, audio: words("yes please") });
  check("...and it pays the exact amount", r.data.say === "Done. 1,000 rupees paid to Vee." && (await b.get(url)).data.parts[0].paidPaise === 100000, r);
  const seen = app2.log();
  check("The AI is never told phone numbers or keys", seen.includes("Shop site") && !/98000000\d\d/.test(seen) && !seen.includes(app2.db().deals[id].payerKey));
  app2.stop();
  app2.clean();
}

async function expiry() {
  const app = await startApp({ GEMINI_API_KEY: "fake", NODE_OPTIONS: `--import ${pathToFileURL("scripts/lib/fake-gemini.mjs").href} --import ${pathToFileURL("scripts/lib/fast-clock.mjs").href}` });
  const b = browser(app.base);
  await b.register("Vedant");
  const card = (await b.post("/api/voice", { audio: cmd("new_deal", "Pay Akshat 6000") })).data.card;
  await new Promise((r) => setTimeout(r, 2500)); // over a minute on the app's clock
  const r = await b.post("/api/voice/confirm", { id: card.id, answer: "yes" });
  check("A question expires after 60 seconds", /closed/.test(r.data.say), r);
  const bad = await b.post("/api/voice", { audio: "aGVsbG8=" });
  check("Something that isn't a recording is refused", bad.status === 400, bad);
  const guest = await browser(app.base).post("/api/voice", { audio: cmd("new_deal", "Pay Akshat 6000") });
  check("A new deal by voice needs an account", /sign in/.test(guest.data.say), guest);
  app.stop();
  app.clean();
}

async function sampleMode() {
  const app = await startApp();
  const b = browser(app.base);
  await b.register("Vedant");
  let r = await b.post("/api/voice", { sample: true });
  r = await b.post("/api/voice/confirm", { id: r.data.card.id, answer: "yes" });
  const deal = (await b.get(`/api/deals/${r.data.goto?.split("/").pop()}`)).data;
  check("Without an AI key, the sample sentence makes a Rs 6,000 deal", deal?.parts?.[0].amountPaise === 600000 && deal.payer === "Vedant" && deal.aiMode === "sample" && deal.parts[0].quoteFound, r);
  app.stop();
  app.clean();
}

async function realAudio() {
  process.loadEnvFile(".env.local");
  const dir = mkdtempSync(path.join(tmpdir(), "proviso-tts-"));
  const lines = {
    pay: "Pay Akshat 6000 when he sends me the finished poster for our hackathon.",
    take: "Take 6000 from Yash when I deliver the wooden lamp to him.",
    vague: "Pay Akshat 6000 when he gets the work done.",
    noAmount: "Pay Akshat when he sends me the logo.",
    answer: "He should deliver a red poster with the word Merry Hacks on it.",
    status: "What is still missing?",
    yes: "Yes.",
    but: "Yes, but make it five thousand.",
    no: "No.",
  };
  execFileSync("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Speech; $f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000,'Sixteen','Mono'); $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; ${Object.entries(lines).map(([k, t]) => `$s.SetOutputToWaveFile('${path.join(dir, k + ".wav")}',$f); $s.Speak('${t}')`).join("; ")}; $s.Dispose()`]);
  const audio = Object.fromEntries(Object.keys(lines).map((k) => [k, readFileSync(path.join(dir, k + ".wav")).toString("base64")]));
  rmSync(dir, { recursive: true });
  const silence = Buffer.from(audio.yes, "base64").fill(0, 44).toString("base64");
  const env = { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.CHECK_MODEL || "gemini-3.1-flash-lite" };
  const [app, app2] = await Promise.all([startApp(env), startApp(env)]);
  const b = browser(app.base);
  const c = browser(app2.base);
  await Promise.all([b.register("Vedant"), c.register("Vedant")]);
  const make = async (who, key) => {
    const r = await who.post("/api/voice", { audio: audio[key] });
    if (r.data?.kind !== "card") return { r };
    const made = await who.post("/api/voice/confirm", { id: r.data.card.id, answer: "yes" });
    const id = made.data?.goto?.split("/").pop();
    return { r: made, heard: r.data.heard, deal: id && (await who.get(`/api/deals/${id}`)).data };
  };
  const line = (d) => d && `${d.payer} pays ${d.worker} Rs ${d.parts.map((p) => p.amountPaise / 100)}: ${d.parts.map((p) => p.requirement)}`;

  const [pay, vague] = await Promise.all([make(b, "pay"), make(c, "vague")]);
  check("Real voice: 'Pay Akshat 6000' makes you the payer", pay.deal?.payer === "Vedant" && /akshat/i.test(pay.deal.worker) && pay.deal.parts[0].amountPaise === 600000 && pay.deal.sides.join() === "payer", pay.r);
  console.log(`      heard: ${pay.heard}\n      ${line(pay.deal)}`);
  check("Real voice: 'when he gets the work done' gets a question", vague.r.data?.kind === "question", vague.r);
  console.log("      asks:", vague.r.data?.say);
  if (vague.r.data?.kind === "question") {
    const r = await c.post("/api/voice", { audio: audio.answer, draft: vague.r.data.draft });
    check("Real voice: answering the question makes the deal", !!r.data?.goto, r);
  }
  const [take, noAmount] = await Promise.all([make(b, "take"), make(c, "noAmount")]);
  check("Real voice: 'Take 6000 from Yash' makes Yash the payer", /yash/i.test(take.deal?.payer) && take.deal.worker === "Vedant" && take.deal.sides.join() === "worker", take.r);
  console.log(`      heard: ${take.heard}\n      ${line(take.deal)}`);
  check("Real voice: no amount gets a question", noAmount.r.data?.kind === "question", noAmount.r);
  console.log("      asks:", noAmount.r.data?.say);

  const status = await b.post("/api/voice", { audio: audio.status });
  check("Real voice: a question gets a status answer", status.data?.kind === "say" && /waiting|join/i.test(status.data.say), status);
  const card = (await b.post("/api/voice", { sample: true })).data.card.id;
  const but = await b.post("/api/voice/confirm", { id: card, audio: audio.but });
  check("Real voice: 'Yes, but make it five thousand' is not a yes", but.data?.kind === "unclear", but);
  const noise = Buffer.from(audio.yes, "base64");
  for (let i = 44; i + 1 < noise.length; i += 2) noise.writeInt16LE(Math.round((Math.random() - 0.5) * 8000), i);
  const quiet = await Promise.all([silence, noise.toString("base64")].map((a) => b.post("/api/voice/confirm", { id: card, audio: a })));
  check("Real voice: silence and steady noise are not a yes", quiet.every((q) => q.data?.kind === "unclear" && q.data.heard === ""), quiet);
  const no = await b.post("/api/voice/confirm", { id: card, audio: audio.no });
  check("Real voice: 'No' cancels", /didn't do anything/.test(no.data?.say), no);
  const card2 = (await c.post("/api/voice", { sample: true })).data.card.id;
  const yes = await c.post("/api/voice/confirm", { id: card2, audio: audio.yes });
  check("Real voice: 'Yes' confirms", !!yes.data?.goto || yes.data?.kind === "question", yes);
  for (const a of [app, app2]) a.stop(), a.clean();
}

/** The sentence that once went wrong, several times over. */
async function sides() {
  process.loadEnvFile(".env.local");
  const app = await startApp({ GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.CHECK_MODEL || "gemini-3.1-flash-lite" });
  const say = async (text) => {
    const b = browser(app.base);
    await b.register("Vedant");
    const card = (await b.post("/api/voice", { sample: true })).data.card.id;
    const r = await b.post("/api/voice/confirm", { id: card, answer: "yes", text });
    return r.data?.goto ? (await b.get(`/api/deals/${r.data.goto.split("/").pop()}`)).data : r;
  };
  const take = ["take 6000 from Yash when I deliver the wooden lamp to him", "Yash se 6000 lena hai jab main usko lamp de dun", "collect 2500 from Akshat once I send him the logo file"];
  const pay = ["pay Akshat 6000 when he sends the poster", "Akshat ko 6000 dena jab wo poster bana ke bhej de", "Yash ko 500 de dena jab laal dabba mil jaye"];
  const got = await Promise.all([...take, ...pay].map(say));
  got.forEach((d, i) => check(`"${[...take, ...pay][i]}": you are the ${i < 3 ? "worker" : "payer"}`, d.sides?.join() === (i < 3 ? "worker" : "payer") && d[i < 3 ? "worker" : "payer"] === "Vedant" && !/_[0-9a-f]{8}/.test(JSON.stringify([d.parts?.map((p) => p.requirement), d.title])), d));
  app.stop();
  app.clean();
}

const real = process.argv.includes("real");
await runGroups(process.argv.includes("sides") ? [sides] : real ? [realAudio] : [rules, yesNo, managing, expiry, sampleMode]);
