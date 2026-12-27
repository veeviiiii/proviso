// Asks a real Chrome whether the app can be installed, and checks the icons and iPhone tags.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { check, runGroups, startApp } from "./lib/server.mjs";

const chromePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => p && existsSync(p));

async function install() {
  const app = await startApp();
  const base = app.base.replace("127.0.0.1", "localhost");
  const res = await fetch(base + "/manifest.webmanifest");
  const m = await res.json();
  check("Manifest is served with the right fields", res.ok && m.name === "Proviso" && m.short_name === "Proviso" && m.start_url === "/" && m.display === "standalone" && m.theme_color === "#0C0C0E" && m.background_color === "#0C0C0E", m);
  for (const icon of m.icons) {
    const png = Buffer.from(await (await fetch(base + icon.src)).arrayBuffer());
    const { width, height, format } = await sharp(png).metadata();
    check(`Icon loads: ${icon.src}`, format === "png" && `${width}x${height}` === icon.sizes);
  }
  const html = await (await fetch(base)).text();
  for (const [name, re] of Object.entries({
    "apple-touch-icon": /rel="apple-touch-icon"/,
    "apple-mobile-web-app-capable": /name="apple-mobile-web-app-capable" content="yes"/,
    "viewport-fit=cover": /viewport-fit=cover/,
    "theme-color": /name="theme-color" content="#0C0C0E"/,
  })) check(`Page has ${name}`, re.test(html));

  const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", "--no-first-run", `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "proviso-chrome-"))}`, "about:blank"]);
  try {
    const port = await new Promise((resolve, reject) => {
      chrome.stderr.on("data", (d) => /127\.0\.0\.1:(\d+)/.exec(d) && resolve(/127\.0\.0\.1:(\d+)/.exec(d)[1]));
      setTimeout(() => reject(new Error("Chrome did not start")), 15_000);
    });
    const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let n = 0;
    const waiting = new Map();
    const events = [];
    ws.onmessage = (e) => {
      const d = JSON.parse(e.data);
      if (d.id) waiting.get(d.id)(d.result ?? d.error);
      else events.push(d);
    };
    const ask = (method, params = {}) => new Promise((r) => (waiting.set(++n, r), ws.send(JSON.stringify({ id: n, method, params }))));
    await Promise.all([ask("Page.enable"), ask("Runtime.enable")]);
    await ask("Page.navigate", { url: base });
    await new Promise((r) => setTimeout(r, 2500));
    const manifest = await ask("Page.getAppManifest");
    check("Chrome finds the manifest with no errors", manifest.url?.endsWith("/manifest.webmanifest") && manifest.errors.length === 0, manifest);
    const { installabilityErrors } = await ask("Page.getInstallabilityErrors");
    check("Chrome says the app can be installed", installabilityErrors?.length === 0, installabilityErrors);
    const bad = events.filter((e) => e.method === "Runtime.exceptionThrown");
    check("No script errors in a normal tab", !bad.length, bad);
    ws.close();
  } finally {
    chrome.kill();
  }
  app.stop();
  app.clean();
}
await runGroups([install]);
