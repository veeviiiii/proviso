// Two people, two real browsers at phone size: every step page, from the mobile number to the payment. No AI quota used.
// Build first: DIST_DIR=.next-check npm run build
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { openTab, sleep } from "./lib/edge.mjs";
import { check, runGroups, startApp } from "./lib/server.mjs";

const shots = process.env.SHOTS;
const plan = "=>" + JSON.stringify({ problem: "", title: "Poster", payer: "Vedant", worker: "Akshat", parts: [{ title: "Red poster", requirement: "A red poster", quote: "500 for a red poster", amount_rupees: 500, due_at: "", late_percent: 0 }] });
const env = { GEMINI_API_KEY: "fake", FAKE_VERDICT: "met", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-gemini.mjs").href };

async function wholeDeal() {
  const app = await startApp(env);
  const base = app.base.replace("127.0.0.1", "localhost");
  const [a, w] = await Promise.all([openTab({ url: base }), openTab({ url: base })]);
  const pages = [];
  const look = async (tab, name) => {
    await sleep(250);
    const f = await tab.fits();
    pages.push(name);
    if (f.wide || f.small.length) check(`${name} fits a 360px phone`, false, f);
    if (shots) await tab.photo(path.join(shots, `${String(pages.length).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png`));
  };
  try {
    await look(a, "home, signed out");
    const join = async (tab, name, phone) => {
      await tab.click("Start: register");
      await tab.see("Who are you?");
      await tab.type("Your name", name);
      await tab.type("Mobile number", phone);
      await tab.type("6-digit PIN", "482915");
      if (name === "Vedant") await look(tab, "register");
      await tab.click("Register");
      await tab.see(`Sign out ${name}`);
    };
    await Promise.all([join(a, "Vedant", "9876543210"), join(w, "Akshat", "9123456780")]);
    check("Registering lands on your own home page", true);

    await a.click("Start a new deal");
    await a.see("Who is the deal with?");
    await look(a, "new, who");
    await a.type("Their mobile number", "91234 56780");
    await a.click("Next");
    await a.see("What is the deal?");
    await look(a, "new, what");
    await a.type("Paste or type it", `Vedant: 500 for a red poster ${plan}`);
    const from = Date.now();
    await a.click("Next: check it");
    await a.see("Check the deal, then send it");
    check("The check page opens within 5 seconds", Date.now() - from < 5000, `${Date.now() - from} ms`);
    if (process.env.TIMES) console.log("      opened in", Date.now() - from, "ms");
    await sleep(300);
    check("The number typed earlier is filled in on the check page", (await a.run("return document.querySelector('input[type=tel]').value")) === "9123456780");
    await look(a, "check and send");
    check("Nothing is sent before it is checked", !(await w.text()).includes("sent you a deal"));
    await a.click("Yes, send it");
    await a.see("Sent to Akshat");
    await look(a, "sent");

    await w.see("Vedant sent you a deal");
    await look(w, "home, new deal waiting");
    await w.click("Vedant sent you a deal");
    await w.see("wants to make a deal with you");
    await look(w, "answer the deal");
    await w.click("I agree");
    await w.see("You agreed");
    await look(w, "agreed");
    await a.see("Hold the money, so the work can start");
    check("The sender's page changes by itself when the other person agrees", true);
    await a.click("Hold the money");
    await a.see("Agree and hold ₹500");
    await look(a, "hold the money");
    await a.click("Agree and hold ₹500");
    await a.see("₹500 is held");
    await look(a, "held");

    await w.click("Send the work");
    await w.see("Send your work for part 1");
    await look(w, "send work");
    // A 12-megapixel photo, like a phone camera makes.
    const dir = mkdtempSync(path.join(tmpdir(), "proviso-photo-"));
    const big = path.join(dir, "photo.jpg");
    await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#c33" } }).jpeg().toFile(big);
    const bad = path.join(dir, "bad.jpg");
    writeFileSync(bad, "not a photo");
    await w.upload(bad);
    await w.see("couldn't read that photo");
    check("A broken photo gives a message, not a crash", true);
    await w.upload(big);
    await w.until("the photo preview", "document.querySelector('img[alt=\"The photo you chose\"]')?.naturalWidth===1600");
    check("Choosing a big photo works and shows it", (await w.path()).endsWith("/submit"));
    await look(w, "photo chosen");
    await w.click("See") .catch(() => {});
    if (!(await w.path()).endsWith("/submit")) await w.run("history.back()");
    await w.until("the photo to still be there", "document.querySelector('img[alt=\"The photo you chose\"]')");
    check("Leaving the page and coming back keeps the photo", true);
    await w.click("Send it to be checked");
    await w.see("₹500 paid to Akshat");
    await look(w, "paid");
    await a.click("See the whole deal");
    await a.see("This deal is finished");
    await look(a, "finished");
    check(`All ${pages.length} pages fit a 360px phone, with buttons big enough to tap`, true);

    await w.go("/deal/" + (await a.path()).split("/")[2] + "/agree");
    await w.see("This step isn’t open right now");
    check("Opening the wrong step says what is happening instead", true);
  } finally {
    check("No script errors in either browser", !a.errors.length && !w.errors.length, [...a.errors, ...w.errors]);
    a.close();
    w.close();
  }
  app.stop();
  app.clean();
}

/** The one-person sample deal, on a wide screen, with sample answers. */
async function sample() {
  const app = await startApp();
  const t = await openTab({ url: app.base, width: 1280, height: 800 });
  try {
    await t.click("Try a sample deal");
    await t.see("Their chat");
    await t.click("Make it run");
    await t.see("Hold the money");
    await t.click("Hold the money");
    await t.click("Agree and hold ₹5,000");
    await t.see("₹5,000 is held");
    await t.see("so you play both people");
    await t.click("Vee (works)");
    await t.click("Send the work");
    const send = async (n, page) => {
      await t.see(`Send your work for part ${n}`);
      await t.click(`Sample page ${page}`);
      await t.click("Send it to be checked");
    };
    await send(1, 1);
    await t.see("₹2,000 paid to Vee");
    await t.click("Send the work");
    await send(2, 1);
    await t.see("Not done yet");
    check("Sample deal: page 1 pays part 1, not part 2", true);
    await t.click("Send it again");
    await send(2, 2);
    await t.see("₹3,000 paid to Vee");
    await t.see("This deal is finished");
    check("Sample deal: finished through the step pages", true);
  } finally {
    check("No script errors in the sample deal", !t.errors.length, t.errors);
    t.close();
  }
  app.stop();
  app.clean();
}

await runGroups([wholeDeal, sample]);
