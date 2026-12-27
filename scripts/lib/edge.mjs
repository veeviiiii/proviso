// Drives a real Edge or Chrome for the browser checks. Each person gets a separate, temporary profile.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const browserPath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => p && existsSync(p));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The browser is given a port here, because the ones it picks by itself can be on the list fetch refuses, such as 6667.
let next = 40_000 + ((process.pid * 7) % 9_000);

export async function openTab({ url, width = 360, height = 740, flags = [], before = "" }) {
  const child = spawn(browserPath, ["--headless=new", `--remote-debugging-port=${next++}`, "--no-first-run", "--mute-audio", ...flags, `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "proviso-tab-"))}`, "about:blank"]);
  const port = await new Promise((resolve, reject) => {
    child.stderr.on("data", (d) => /127\.0\.0\.1:(\d+)/.exec(d) && resolve(/127\.0\.0\.1:(\d+)/.exec(d)[1]));
    setTimeout(() => reject(new Error("The browser did not start")), 20_000);
  });
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const d = JSON.parse(e.data);
    if (d.id) waiting.get(d.id)(d.result ?? d.error);
    else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
  };
  const ask = (method, params = {}) => new Promise((r) => (waiting.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));
  await Promise.all([ask("Page.enable"), ask("Runtime.enable"), ask("DOM.enable")]);
  await ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  if (before) await ask("Page.addScriptToEvaluateOnNewDocument", { source: before });
  const run = async (expression) => {
    const r = await ask("Runtime.evaluate", { expression: `(async()=>{${expression}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const self = {
    errors, run, ask,
    go: async (u) => (await ask("Page.navigate", { url: new URL(u, url).href }), await sleep(700)),
    path: () => run("return location.pathname"),
    text: () => run("return document.querySelector('main').innerText"),
    async until(what, test, ms = 15_000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await run(`return !!(${test})`).catch(() => false)) return true;
        await sleep(150);
      }
      throw new Error(`${what} did not happen. On ${await self.path()}:\n${(await self.text()).slice(0, 500)}`);
    },
    see: (words, ms) => self.until(`"${words}" on screen`, `document.body.innerText.includes(${JSON.stringify(words)})`, ms),
    async click(words) {
      const find = `[...document.querySelectorAll('button,a,label')].find(b=>!b.disabled&&b.textContent.includes(${JSON.stringify(words)}))`;
      await self.until(`button "${words}"`, find);
      await run(`${find}.click()`);
    },
    // React only notices a value set through the original setter.
    type: (label, value) =>
      run(`const l=[...document.querySelectorAll('label')].find(l=>l.textContent.includes(${JSON.stringify(label)})); const i=l.querySelector('input,textarea'); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),'value').set.call(i,${JSON.stringify(value)}); i.dispatchEvent(new Event('input',{bubbles:true}))`),
    async upload(file, index = 0) {
      const { root } = await ask("DOM.getDocument");
      const { nodeIds } = await ask("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "input[type=file]" });
      await ask("DOM.setFileInputFiles", { files: [file], nodeId: nodeIds[index] });
    },
    /** Page is no wider than the screen, and everything you tap is at least 44px tall. */
    fits: () =>
      run(`const small=[...document.querySelectorAll('main button,main a,main label:has(input[type=file])')].filter(e=>e.offsetParent&&!e.closest('p')&&e.getBoundingClientRect().height<43.5).map(e=>e.textContent.slice(0,40)); return {wide:document.documentElement.scrollWidth>innerWidth, small}`),
    async photo(file) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(file, Buffer.from((await ask("Page.captureScreenshot")).data, "base64"));
    },
    close: () => (ws.close(), child.kill()),
  };
  if (url) await self.go(url);
  return self;
}
