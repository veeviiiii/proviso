import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import ipaddr from "ipaddr.js";
import { LIMITS } from "./config";
import { demoPages } from "./demo-site";
import { AppError } from "./types";

export type PageEvidence = { url: string; text: string };
/** Accepts a base64 WAV recording made by our own voice button. */
export function readAudio(input: unknown): Buffer {
  const bytes = Buffer.from(typeof input === "string" ? input : "", "base64");
  if (bytes.subarray(0, 4).toString() !== "RIFF" || bytes.subarray(8, 12).toString() !== "WAVE")
    throw new AppError("We couldn't read that recording. Please try again.");
  if (bytes.length > (LIMITS.audioSeconds + 2) * 32_000) throw new AppError("That recording is too long. Please keep it under a minute.", 413);
  return bytes;
}

/**
 * Is anybody speaking? Measured here, because AI can invent words when given silence or steady noise.
 * Speech is at least 150 ms that is clearly louder than the quiet moments around it.
 */
export function hasSpeech(wav: Buffer): boolean {
  const frame = 800; // 50 ms at 16 kHz
  const levels: number[] = [];
  for (let at = 44; at + frame * 2 <= wav.length; at += frame * 2) {
    let sum = 0;
    for (let i = 0; i < frame; i++) sum += (wav.readInt16LE(at + i * 2) / 32768) ** 2;
    levels.push(Math.sqrt(sum / frame));
  }
  const room = [...levels].sort((a, b) => a - b)[Math.floor(levels.length / 8)] ?? 0;
  return levels.filter((l) => l > Math.max(0.012, room * 2.5)).length >= 3;
}

export type PhotoEvidence = { mimeType: string; bytes: Buffer };

/** Accepts a base64 image from the browser. The type comes from the bytes, not from what the browser claims. */
export function readImage(input: unknown): PhotoEvidence {
  if (typeof input !== "string") throw new AppError("Please choose a photo.");
  const bytes = Buffer.from(input.replace(/^data:[^,]*,/, ""), "base64");
  if (bytes.length > LIMITS.photoMaxBytes) throw new AppError("That photo is too big. Please choose one under 4 MB.", 413);
  const mimeType = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    ? "image/jpeg"
    : bytes.subarray(0, 4).toString("latin1") === "\x89PNG"
      ? "image/png"
      : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP"
        ? "image/webp"
        : "";
  if (!mimeType) throw new AppError("That file isn't a photo we can read. Please use a JPG, PNG or WebP image.");
  return { mimeType, bytes };
}

const REFUSED = "That link isn't a public web page. Please use a public http or https address.";

const isPublic = (ip: string) => ipaddr.isValid(ip) && ipaddr.process(ip).range() === "unicast";

function parse(link: string, base?: string): URL {
  let url: URL;
  try {
    url = new URL(link, base);
  } catch {
    throw new AppError("That doesn't look like a link. It should start with http:// or https://");
  }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) throw new AppError(REFUSED);
  return url;
}

/** Every address behind the name must be public. Returns the one we will connect to. */
async function publicAddress(url: URL) {
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (/(^|\.)(localhost|local|internal)$/i.test(host)) throw new AppError(REFUSED);
  if (ipaddr.isValid(host)) {
    if (!isPublic(host)) throw new AppError(REFUSED);
    return { address: host, family: ipaddr.parse(host).kind() === "ipv6" ? 6 : 4 };
  }
  const found = await dns.lookup(host, { all: true }).catch(() => []);
  if (!found.length) throw new AppError("Couldn't find that website. Please check the link.");
  if (!found.every((f) => isPublic(f.address))) throw new AppError(REFUSED);
  return found.find((f) => f.family === 4) ?? found[0];
}

function get(url: URL, to: { address: string; family: number }, signal: AbortSignal) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        signal,
        agent: false,
        headers: { "user-agent": "ProvisoChecker/1.0", accept: "text/html,text/plain;q=0.9", "accept-encoding": "identity" },
        // Connect to the address we checked, so the name can't change to a private one in between.
        lookup: (_host, opts, cb) =>
          opts.all ? cb(null, [to]) : (cb as (e: null, a: string, f: number) => void)(null, to.address, to.family),
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > LIMITS.linkMaxBytes) req.destroy(new AppError("That page is too big to check (over 1 MB)."));
          else chunks.push(c);
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("error", reject);
  });
}

function unzip(body: Buffer, encoding = "") {
  const o = { maxOutputLength: LIMITS.linkMaxBytes };
  if (encoding === "gzip") return zlib.gunzipSync(body, o);
  if (encoding === "br") return zlib.brotliDecompressSync(body, o);
  if (encoding === "deflate") return zlib.inflateSync(body, o);
  return body;
}

/** Page to plain text, keeping forms, fields and buttons, because deals are often about those. */
export function pageToText(html: string): string {
  const lower = html.toLowerCase();
  let out = "";
  let i = 0;
  while (i < html.length && out.length < 40_000) {
    const open = html.indexOf("<", i);
    out += html.slice(i, open < 0 ? undefined : open);
    if (open < 0) break;
    if (html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    const close = html.indexOf(">", open);
    if (close < 0) break;
    const tag = html.slice(open + 1, Math.min(close, open + 1500));
    const name = /^\/?[a-z0-9]+/i.exec(tag)?.[0].toLowerCase() ?? "";
    const attr = (a: string) => new RegExp(`\\b${a}\\s*=\\s*["']?([^"'>]{0,200})`, "i").exec(tag)?.[1] ?? "";
    i = close + 1;
    if (["script", "style", "template"].includes(name)) {
      const end = lower.indexOf(`</${name}`, i);
      i = end < 0 ? html.length : end;
    } else if (name === "form") out += `\n[FORM method=${attr("method") || "get"} action=${attr("action")}]\n`;
    else if (name === "/form") out += "\n[END FORM]\n";
    else if (name === "input") out += ` [INPUT type=${attr("type") || "text"} name=${attr("name")} ${attr("placeholder")}] `;
    else if (name === "textarea" || name === "select") out += ` [${name.toUpperCase()} name=${attr("name")}] `;
    else if (name === "button") out += " [BUTTON] ";
    else if (name === "a") out += ` [LINK ${attr("href")}] `;
    else if (name === "img") out += ` [IMAGE ${attr("alt")}] `;
    else out += /^\/?(span|b|i|em|strong|small)$/.test(name) ? " " : "\n";
  }
  const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'", "#8377": "₹" };
  return out
    .replace(/&(#?\w{1,8});/g, (m, e) => entities[e] ?? m)
    .replace(/[ \t\r]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim()
    .slice(0, 20_000);
}

export async function openLink(link: string): Promise<PageEvidence> {
  if (Object.hasOwn(demoPages, link)) return { url: link, text: pageToText(demoPages[link]) };

  const signal = AbortSignal.timeout(LIMITS.linkTimeoutMs);
  const timedOut = new Promise<never>((_, no) =>
    signal.addEventListener("abort", () => no(new AppError("That page took too long to open (over 8 seconds).")), { once: true }),
  );
  timedOut.catch(() => {});

  const run = async (): Promise<PageEvidence> => {
    let url = parse(link);
    for (let hop = 0; hop < 5; hop++) {
      const res = await get(url, await publicAddress(url), signal);
      if (res.status >= 300 && res.status < 400 && res.headers.location) {
        url = parse(res.headers.location, url.href); // the new address is checked again
        continue;
      }
      if (res.status !== 200) throw new AppError(`That page didn't open. The website answered with error ${res.status}.`);
      const type = res.headers["content-type"] ?? "text/html";
      if (!/text\/|html|json/i.test(type)) throw new AppError("That link isn't a web page.");
      return { url: url.href, text: pageToText(unzip(res.body, res.headers["content-encoding"]).toString("utf8")) };
    }
    throw new AppError("That link redirects too many times.");
  };

  try {
    return await Promise.race([run(), timedOut]);
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError("Couldn't open that link. Please check it works in a browser.");
  }
}
