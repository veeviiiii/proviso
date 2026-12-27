// A whole deal by voice in a real browser, without one tap after the mic is allowed. The words are scripted, so this checks the
// conversation, not the browser's hearing. Never run the real recogniser from a script: it listens to the computer's own mic.
import { pathToFileURL } from "node:url";
import { openTab, sleep } from "./lib/edge.mjs";
import { check, runGroups, startApp } from "./lib/server.mjs";

const plan = "=>" + JSON.stringify({ problem: "", title: "Poster", payer: "Vedant", worker: "Akshat", parts: [{ title: "Poster", requirement: "A red poster", quote: "x", amount_rupees: 500, due_at: "", late_percent: 0 }] });

// Stands in for the browser's ears and mouth. It fails loudly if the app ever listens while it is talking.
const fakeSpeech = `
window.said=[]; window.ear=null; window.overlap=0; window.talking=false;
class R{ start(){ if(window.talking) window.overlap++; setTimeout(()=>{ if(this.dead) return; window.ear=this; this.onaudiostart?.() },120); } abort(){ this.dead=true; if(window.ear===this) window.ear=null; } }
window.SpeechRecognition=window.webkitSpeechRecognition=R;
window.hear=(t)=>{ if(!window.ear) return false; window.ear.onresult?.({results:[{isFinal:true,length:1,0:{transcript:t}}]}); return true; };
const synth={speaking:false,pending:false,resume(){},cancel(){clearTimeout(this.t);this.speaking=window.talking=false;},getVoices:()=>[{lang:'en-IN',name:'Test',voiceURI:'t',localService:true}],
 speak(u){ if(window.ear) window.overlap++; window.said.push(u.text); this.speaking=window.talking=true; setTimeout(()=>u.onstart?.({}),10); this.t=setTimeout(()=>{this.speaking=window.talking=false;u.onend?.({})},150); }};
window.sent=[]; const send=window.fetch; window.fetch=(u,o)=>{ if(o?.body) window.sent.push([String(u),String(o.body)]); return send(u,o); };
Object.defineProperty(window,'speechSynthesis',{value:synth}); window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
`;

const withAi = { GEMINI_API_KEY: "fake", FAKE_VERDICT: "met", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-gemini.mjs").href };
const flags = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];
const said = (t) => t.run("return window.said");
/** Says something, then waits for what should happen on the page. */
const tell = async (t, words, what, test) => {
  await t.until(`listening for "${words}"`, "window.ear && !window.talking");
  await sleep(150);
  await t.run(`window.hear(${JSON.stringify(words)})`);
  await t.until(`${what} after "${words}" (said back: ${JSON.stringify((await said(t)).slice(-2))})`, test, 9000);
};
/** Says something, then waits for the app's spoken answer. */
const answerTo = async (t, words, answer) => {
  const before = (await said(t)).length;
  await tell(t, words, `"${answer}"`, `window.said.slice(${before}).some(s=>new RegExp(${JSON.stringify(answer)},'i').test(s))`);
};

async function scripted() {
  const app = await startApp(withAi);
  const base = app.base.replace("127.0.0.1", "localhost");
  const tabs = await Promise.all([1, 2].map(() => openTab({ url: base, flags, before: fakeSpeech })));
  const [a, w] = tabs;
  const register = (t, name, phone) => t.run(`await fetch('/api/account',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'register',name:'${name}',phone:'${phone}',pin:'482915'})}); localStorage.setItem('proviso_voice','on')`);
  const waits = {};
  const say = async (t, words, answer) => {
    const from = Date.now();
    await answerTo(t, words, answer);
    waits[words.slice(0, 40)] = Date.now() - from;
  };
  try {
    await Promise.all([register(a, "Vedant", "9876543210"), register(w, "Akshat", "9123456780")]);
    await Promise.all(tabs.map((t) => t.ask("Page.navigate", { url: base })));
    await Promise.all(tabs.map((t) => t.see("Say “Hey Proviso”")));
    check("After voice was on once, it waits for 'Hey Proviso' by itself", true);

    await a.run("window.hear('so I told him pay 500 when it is done')");
    await sleep(1200);
    const before = (await said(a)).length;
    await a.run("window.hear('hey proviso')");
    await a.see("Speak now");
    await sleep(1500);
    await a.run("window.hear('hey proviso what is next')");
    await a.until("an answer to words said after a pause", "window.said.length>0");
    check("'Hey Proviso', a pause, then the question works", true);
    await a.run("window.said.length=0");
    await a.until("listening again", "window.ear && !window.talking");
    await a.run("window.hear('thats all')");
    await a.see("Say “Hey Proviso”");
    check("Talk without the wake words is ignored", before === 0, before);
    await say(a, "hey proviso start a new deal", "Who is the deal with");
    await say(a, "91234 56780", "What is the deal");
    await a.until("the page to follow", "location.pathname==='/new/deal'");
    check("The page follows the conversation", true);
    await say(a, `Pay Akshat 500 when he sends a red poster ${plan}`, "Is that right");
    await say(a, "yes", "Sent to Akshat");
    await w.until("the news on the other phone", "window.said.some(s=>/Vedant sent you a deal/.test(s))");
    check("The other person's app says the news aloud by itself", true);
    await say(w, "I agree", "pays you 500 rupees");
    await say(w, "yes", "You agreed");
    await a.until("the news that Akshat agreed", "window.said.some(s=>/Hold the money/i.test(s))");
    await say(a, "agree and hold 500", "Hold 500 rupees for Akshat");
    await say(a, "agree and hold 500", "500 rupees is held");
    check("'Agree and hold 500' holds the money", true);
    await w.until("the news that the money is held", "window.said.some(s=>/Send your work/i.test(s))");
    await say(w, "send the work", "Send your work for part 1");
    await tell(w, "write a note um the poster is in A3 size", "the note typed in its box", "[...document.querySelectorAll('label')].find(l=>/Note/.test(l.innerText)).querySelector('input').value==='The poster is in A3 size'");
    await tell(w, "the link is my shop dot com slash poster", "the link typed in its box", "document.querySelector('input[inputmode=url]').value==='https://myshop.com/poster'");
    check("A note and a link are typed into their boxes by voice", true);
    await say(w, "open the camera", "camera is open");
    await say(w, "take the photo", "Got it");
    check("The camera takes the photo by voice", await w.run("return !!document.querySelector('img[alt=\"The photo you chose\"]')?.naturalWidth"));
    await say(w, "submit it", "Send your photo");
    await say(w, "yes", "500 rupees paid to Akshat");
    await a.until("the news that it is finished", "window.said.some(s=>/finished/i.test(s))");
    console.log("      ms from the last word to the spoken answer:", JSON.stringify(waits));
    check("A whole deal, start to paid, with no taps", true);
    const overlap = await Promise.all(tabs.map((t) => t.run("return window.overlap")));
    check("It never listens while it is talking", overlap.join() === "0,0", overlap);
    await w.until("back to waiting for the wake words", "document.body.innerText.includes('Hey Proviso')", 12_000);
    check("After a quiet spell it goes back to waiting", true);
  } finally {
    const errors = tabs.flatMap((t) => t.errors);
    check("No script errors", !errors.length, errors);
    if (process.env.SAY) console.log(JSON.stringify(await Promise.all(tabs.map(said)), null, 1));
    tabs.forEach((t) => t.close());
  }
  app.stop();
  app.clean();
}

/** Registering, signing in and moving around, from the front page, without touching anything. */
async function signingIn() {
  const app = await startApp(withAi);
  const base = app.base.replace("127.0.0.1", "localhost");
  const t = await openTab({ url: base, flags, before: fakeSpeech + "if(!localStorage.proviso_voice) localStorage.setItem('proviso_voice','on');" });
  const say = (words, answer) => answerTo(t, words, answer);
  const field = (label) => `[...document.querySelectorAll('label')].find(l=>l.innerText.includes('${label}')).querySelector('input')`;
  try {
    await t.go("/");
    await t.see("Say “Hey Proviso”");
    check("The front page always says how to work hands-free", await t.run("const m=document.querySelector('.mic').getBoundingClientRect(); return document.querySelector('.mic').innerText.includes('to work hands-free') && m.top>0 && m.bottom<=innerHeight && m.left>=0 && m.right<=innerWidth"));
    await say("hey proviso how does it work", "Both of you agree");
    await t.until("the page to scroll to it", "scrollY>1000");
    await tell(t, "go to the top", "the top of the page", "scrollY<5");
    const theme = await t.run("return document.documentElement.dataset.theme");
    const other = theme === "dark" ? "light" : "dark";
    await tell(t, `switch to ${other} mode`, `${other} colours`, `document.documentElement.dataset.theme==='${other}'`);
    check("It scrolls and switches light and dark by voice", true);

    await say(`pay Akshat 500 when he sends a red poster ${plan}`, "Do you already have an account");
    await t.until("the sign-in page", "location.pathname==='/signin'");
    await say("I'm new here", "your name");
    await say("my name is Riya Shah", "Hi Riya Shah.*mobile number");
    await say("nine eight double seven", "I heard 4 digits");
    await say("nine eight seven six five, 4 3 2 1 2", "9 8 7 6 5, 4 3 2 1 2.*Choose a 6-digit PIN");
    check("You can see the name and number it heard", await t.run(`return ${field("Your name")}.value==='Riya Shah' && ${field("Mobile number")}.value==='9876543212'`));
    await say("forty eight twenty nine fifteen", "same PIN once more");
    check("The PIN shows only as dots", await t.run(`const i=${field("6-digit PIN")}; return i.type==='password' && i.value==='482915' && !/4 ?8 ?2 ?9/.test(document.body.innerText)`));
    await say("4 8 2 9 1 6", "Those two were different");
    await say("482915", "same PIN once more");
    await say("four eight two nine one five", "You're in, Riya Shah");
    await t.until("the deal they asked for before registering", "window.said.some(s=>/Vedant|Riya/.test(s)&&/Is that right/.test(s))");
    check("Registers by voice, then carries on with what was asked", app.db().accounts && Object.values(app.db().accounts).some((x) => x.name === "Riya Shah" && x.phone === "9876543212"));
    await say("yes", "Which side are you on");
    await say("I pay", "Check the deal, then send it");
    check("It presses 'I'm Vedant, I pay' when you say 'I pay'", (await t.path()).endsWith("/invite"), await t.path());

    await say("open history", "Here is your history");
    await t.until("the history page", "location.pathname==='/history'");
    await tell(t, "go back", "the page before", "location.pathname!=='/history'");
    await say("open people", "people you deal with");
    await say("start a new deal", "Who is the deal with");
    await say("I don't have their number", "What is the deal");
    check("It opens pages and presses buttons by their name", (await t.path()) === "/new/deal");
    await say("sign me out", "You're signed out");
    await t.until("the front page", "location.pathname==='/' && !!document.querySelector('.land')");
    await say("482915", "Say sign me in first");
    await say("my pin is 4 8 2 9 1 5", "Say sign me in first");
    check("A PIN said too early stays hidden", !(await t.run("return /4 ?8 ?2 ?9/.test(document.body.innerText)")));
    await say("sign me in", "mobile number");
    await say("98765 43212", "6-digit PIN");
    await say("111111", "don't match");
    await say("482915", "You're in, Riya Shah");
    check("Signs out and back in by voice, and survives a wrong PIN", true);
    const leaks = await t.run("return {said:window.said.filter(s=>/4 ?8 ?2 ?9 ?1/.test(s)), sent:window.sent.filter(([u,b])=>/482915|4 8 2 9|four eight|forty eight/.test(b)&&!u.endsWith('/api/account')).map(([u])=>u)}");
    check("The PIN is never spoken, and goes only to our own sign-in", !leaks.said.length && !leaks.sent.length, leaks);
    check("It never listens while it is talking", (await t.run("return window.overlap")) === 0);
  } finally {
    check("No script errors", !t.errors.length, t.errors);
    if (process.env.SAY) console.log(JSON.stringify(await said(t), null, 1));
    t.close();
  }
  app.stop();
  app.clean();
}

await runGroups([scripted, signingIn]);
