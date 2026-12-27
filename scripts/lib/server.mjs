// Helpers for the check scripts: starts the built app on its own port with its own data folder.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

export const DIST = process.env.CHECK_DIST || ".next-check"; // set it to check a second build at the same time
const running = new Set();
const logs = [];

// Picked here, not by Windows, because fetch refuses some low ports, such as 6667.
const freePort = () =>
  new Promise((resolve) => {
    const port = 20_000 + Math.floor(Math.random() * 20_000);
    const s = createServer();
    s.once("error", () => resolve(freePort())); // taken, try another
    s.listen(port, () => s.close(() => resolve(port)));
  });

export async function startApp(env = {}, dir = mkdtempSync(path.join(tmpdir(), "proviso-check-"))) {
  const port = await freePort();
  let log = "";
  const child = spawn("npm start", {
    shell: true,
    env: { ...process.env, STRIPE_SECRET_KEY: "", GEMINI_API_KEY: "", DIST_DIR: DIST, ...env, PORT: String(port), DATA_DIR: dir },
  });
  for (const out of [child.stdout, child.stderr]) out.on("data", (d) => ((log += d), logs.push(String(d))));
  running.add(child);
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    if (i > 80) throw new Error("App did not start:\n" + log);
    await new Promise((r) => setTimeout(r, 250));
  }
  return {
    base, dir, port,
    log: () => log,
    db: () => JSON.parse(readFileSync(path.join(dir, "db.json"), "utf8")),
    editDb(fn) {
      const db = this.db();
      fn(db);
      writeFileSync(path.join(dir, "db.json"), JSON.stringify(db));
    },
    stop: () => stop(child),
    clean: () => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }),
  };
}

function stop(child) {
  running.delete(child);
  try {
    if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill();
  } catch {}
}

/** One person's browser: remembers cookies. */
let phone = 9800000000;
export function browser(base) {
  let cookie = "";
  const self = { base };
  const call = async (url, body, headers = {}) => {
    const res = await fetch(self.base + url, {
      method: body ? "POST" : "GET",
      headers: { cookie, ...(body ? { "content-type": "application/json" } : {}), ...headers },
      body: body && JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) cookie = c.split(";")[0];
    const data = await res.json().catch(() => null);
    return { status: res.status, data, error: data?.error };
  };
  return Object.assign(self, {
    get: (u) => call(u),
    post: (u, b) => call(u, b),
    cookie: () => cookie,
    register: (name) => call("/api/account", { action: "register", name, phone: String(phone++), pin: "482915" }),
  });
}

let failed = 0;
export const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + (typeof detail === "string" ? detail : JSON.stringify(detail))}`);
};

export async function runGroups(groups) {
  await Promise.all(
    groups.map(async (g) => {
      try {
        await g();
      } catch (e) {
        check(g.name + " finished", false, e.stack + (e.cause ? "\n    cause: " + (e.cause.code ?? e.cause) : ""));
      }
    }),
  );
  running.forEach((child) => stop(child));
  const aiErrors = logs.join("").match(/Gemini error:.*/g) ?? [];
  if (aiErrors.length) console.log("\nAI errors seen (retried where possible):\n  " + aiErrors.map((l) => l.slice(0, 60) + (/"quotaId.*/.exec(l)?.[0] ?? "")).join("\n  "));
  console.log(failed ? `\n${failed} FAILED` : "\nAll passed");
  process.exitCode = failed ? 1 : 0;
}

export const SAMPLE = readFileSync("lib/config.ts", "utf8").match(/SAMPLE_CHAT = `([\s\S]*?)`/)[1];
