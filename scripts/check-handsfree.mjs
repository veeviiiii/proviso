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
Object.defineProperty(window,'speechSynthesis',{value:synth}); window.SpeechSynthesisUtterance=class{constructor(t){this.text=t}};
`;

async function scripted() {
  const app = await startApp({ GEMINI_API_KEY: "fake", FAKE_VERDICT: "met", NODE_OPTIONS: "--import " + pathToFileURL("scripts/lib/fake-gemini.mjs").href });
  const base = app.base.replace("127.0.0.1", "localhost");
  const flags = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];
  const tabs = await Promise.all([1, 2].map(() => openTab({ url: base, flags, before: fakeSpeech })));
  const [a, w] = tabs;
  const said = (t) => t.run("return window.said");
  const register = (t, name, phone) => t.run(`await fetch('/api/account',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'register',name:'${name}',phone:'${phone}',pin:'482915'})}); localStorage.setItem('proviso_voice','on')`);
  /** Says something, then waits for the app's spoken answer. */
  const waits = {};
  const say = async (t, words, answer) => {
    const before = (await said(t)).length;
    await t.until(`listening for "${words}"`, "window.ear && !window.talking");
    await sleep(150);
    await t.run(`window.hear(${JSON.stringify(words)})`);
    const from = Date.now();
    await t.until(`answer to "${words.slice(0, 60)}" (heard back: ${JSON.stringify((await said(t)).slice(-2))})`, `window.said.slice(${before}).some(s=>new RegExp(${JSON.stringify(answer)},'i').test(s))`, 9000);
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

await runGroups([scripted]);
