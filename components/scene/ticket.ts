import * as T from "three";
import { colour, out, part, type Pen, picture, sheet, soft, token, wipe, write } from "./studio";

type Box = { x: number; y: number; w: number; h: number };
type Layout = {
  tall: boolean; // on phones the ticket stands up and its stub is at the bottom
  w: number;
  h: number;
  tear: number; // where the stub begins
  hole: { x: number; y: number; r: number };
  photo: Box;
  you: Box;
  them: Box;
  stamp: Box;
  print: (g: Pen) => void;
};

/** When each thing happens, from 0 (blank ticket) to 1 (paid). */
export const WHEN = { signYou: [0.04, 0.13], signThem: [0.12, 0.23], coin: [0.24, 0.42], photo: [0.46, 0.57], scan: [0.58, 0.68], tear: [0.73, 0.87], free: [0.8, 0.96], stamp: [0.88, 0.92] } as const;
const span = (p: number, [a, b]: readonly [number, number]) => part(p, a, b);

const NUMBER = "No. 4F2C 81A0";

function bars(g: Pen, b: Box) {
  let x = b.x;
  for (let i = 0; x < b.x + b.w; i++) {
    const w = [3, 7, 5, 3, 10, 4][(i * 7 + (i % 5) * 3) % 6];
    g.fillRect(x, b.y, Math.min(w, b.x + b.w - x), b.h);
    x += w + [4, 3, 7, 5][(i * 3) % 4];
  }
}

function slot(g: Pen, b: Box, words: [string, string]) {
  g.save();
  g.strokeStyle = token("--paper-print");
  g.globalAlpha = 0.55;
  g.lineWidth = 4;
  g.setLineDash([14, 11]);
  g.strokeRect(b.x, b.y, b.w, b.h);
  g.restore();
  g.fillStyle = token("--paper-soft");
  write(g, words[0], b.x + b.w / 2, b.y + b.h / 2 - 6, 35, { align: "center" });
  write(g, words[1], b.x + b.w / 2, b.y + b.h / 2 + 34, 35, { align: "center" });
}

const signLine = (g: Pen, b: Box, who: string, size: number) => {
  g.fillStyle = token("--paper-ink");
  g.fillRect(b.x, b.y + b.h, b.w, 3);
  g.fillStyle = token("--paper-soft");
  write(g, who, b.x, b.y + b.h + size * 1.25, size);
};

const WIDE: Layout = {
  tall: false,
  w: 2048,
  h: 820,
  tear: 1560,
  hole: { x: 1374, y: 392, r: 140 },
  photo: { x: 938, y: 226, w: 250, h: 332 },
  you: { x: 214, y: 540, w: 290, h: 130 },
  them: { x: 552, y: 540, w: 300, h: 130 },
  stamp: { x: 1640, y: 372, w: 330, h: 176 },
  print(g) {
    g.fillStyle = token("--paper-ink");
    write(g, "Poster for the", 208, 168, 96, { weight: 640, wide: true });
    write(g, "college fest", 208, 264, 96, { weight: 640, wide: true });
    g.fillStyle = token("--paper-soft");
    write(g, "Paid when it’s sent, with the", 212, 356, 43);
    write(g, "date and the place on it", 212, 408, 43);
    signLine(g, WIDE.you, "You pay", 38);
    signLine(g, WIDE.them, "Akshat makes it", 38);
    slot(g, WIDE.photo, ["The work", "goes here"]);
    g.fillStyle = token("--paper-soft");
    write(g, "The work", 1063, 640, 38, { align: "center" });
    write(g, "The money", 1374, 640, 38, { align: "center" });
    write(g, "Pay Akshat", 1626, 150, 46);
    write(g, NUMBER, 1626, 734, 38);
    g.fillStyle = token("--paper-ink");
    write(g, "₹500", 1620, 300, 166, { weight: 620 });
    bars(g, { x: 1626, y: 580, w: 350, h: 104 });
  },
};

const TALL: Layout = {
  tall: true,
  w: 1000,
  h: 1600,
  tear: 1236,
  hole: { x: 714, y: 968, r: 160 },
  photo: { x: 96, y: 778, w: 286, h: 380 },
  you: { x: 64, y: 570, w: 390, h: 112 },
  them: { x: 546, y: 570, w: 390, h: 112 },
  stamp: { x: 560, y: 1330, w: 370, h: 196 },
  print(g) {
    g.fillStyle = token("--paper-ink");
    write(g, "Poster for the", 60, 268, 104, { weight: 640, wide: true });
    write(g, "college fest", 60, 372, 104, { weight: 640, wide: true });
    g.fillStyle = token("--paper-soft");
    write(g, "Paid when it’s sent, with the", 64, 456, 53);
    write(g, "date and the place on it", 64, 518, 53);
    signLine(g, TALL.you, "You pay", 46);
    signLine(g, TALL.them, "Akshat makes it", 46);
    slot(g, TALL.photo, ["The work", "goes here"]);
    write(g, "The money", 714, 1190, 46, { align: "center" });
    write(g, "Pay Akshat", 64, 1336, 54);
    g.fillStyle = token("--paper-ink");
    write(g, "₹500", 58, 1500, 184, { weight: 620 });
    bars(g, { x: 560, y: 1330, w: 370, h: 140 });
    g.fillStyle = token("--paper-soft");
    write(g, NUMBER, 560, 1530, 44);
  },
};

const BAND = 146; // the foil strip at the start of the ticket

function bandWords(g: Pen, L: Layout) {
  g.save();
  if (!L.tall) {
    g.translate(102, L.h - 62);
    g.rotate(-Math.PI / 2);
  } else g.translate(60, 102);
  write(g, "Proviso", 0, 0, 84, { weight: 640, wide: true });
  write(g, NUMBER, L.tall ? L.w - 120 : L.h - 124, -4, L.tall ? 44 : 38, { align: "right" });
  g.restore();
}

/** Everything printed on the paper, then the holes punched through it. */
function printPaper(L: Layout) {
  const [c, g] = sheet(L.w, L.h);
  g.fillStyle = token("--paper");
  g.fillRect(0, 0, L.w, L.h);
  g.strokeStyle = token("--paper-print");

  // Fine engraved waves along the paper, and a rosette around the place for the coin.
  const long = L.tall ? L.h : L.w;
  const short = L.tall ? L.w : L.h;
  g.lineWidth = 1.5;
  g.globalAlpha = 0.17;
  for (let k = 0; k < 26; k++) {
    g.beginPath();
    for (let a = 0; a <= long; a += 12) {
      const b = short * (0.5 + 0.47 * Math.sin(a / 260 + (k * Math.PI) / 26) * Math.cos(a / 730 + k * 0.05));
      if (L.tall) g.lineTo(b, a);
      else g.lineTo(a, b);
    }
    g.stroke();
  }
  g.save();
  g.translate(L.hole.x, L.hole.y);
  g.globalAlpha = 0.34;
  for (let k = 0; k < 14; k++) {
    g.beginPath();
    for (let i = 0; i <= 900; i++) {
      const t = (i / 900) * Math.PI * 2;
      const R = L.hole.r * (1.62 + 0.3 * Math.sin(t * 12 + (k * Math.PI) / 7) * (0.72 + 0.28 * Math.cos(t * 4)));
      g.lineTo(Math.cos(t) * R, Math.sin(t) * R);
    }
    g.stroke();
  }
  g.restore();
  // Plain paper under the words, so they stay easy to read.
  g.globalAlpha = 1;

  // the foil strip
  g.fillStyle = token("--foil");
  g.fillRect(0, 0, L.tall ? L.w : BAND, L.tall ? BAND : L.h);
  g.save();
  g.beginPath();
  g.rect(0, 0, L.tall ? L.w : BAND, L.tall ? BAND : L.h);
  g.clip();
  g.globalAlpha = 0.2;
  g.strokeStyle = "white";
  g.lineWidth = 2;
  for (let i = -L.h; i < L.w + L.h; i += 12) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 300, L.h);
    g.stroke();
  }
  g.restore();
  g.fillStyle = token("--paper");
  bandWords(g, L);
  // the metal ring the coin sits in
  g.lineWidth = 15;
  g.strokeStyle = token("--foil");
  g.beginPath();
  g.arc(L.hole.x, L.hole.y, L.hole.r + 7, 0, 7);
  g.stroke();
  L.print(g);

  // Now the punch: the coin's hole, the tear line, a bite at each end of it, and wavy short edges.
  g.globalCompositeOperation = "destination-out";
  const punch = (x: number, y: number, r: number) => {
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  punch(L.hole.x, L.hole.y, L.hole.r);
  const on = (a: number, b: number, r: number) => (L.tall ? punch(b, a, r) : punch(a, b, r));
  for (let b = 47; b < short - 40; b += 17.2) on(L.tear, b, 5);
  for (const b of [0, short]) on(L.tear, b, 30);
  const bites = Math.round(short / 41);
  for (let i = 0; i <= bites; i++) for (const a of [0, long]) on(a, ((i + 0.5) * short) / bites, 11);
  return c;
}

/** Which parts shine like foil, and how the paper feels: a second drawing the light reads. */
function printFinish(L: Layout) {
  const k = 0.5;
  const [shine, g] = sheet(L.w * k, L.h * k);
  g.scale(k, k);
  g.fillStyle = "rgb(0 200 0)"; // green is roughness, blue is metal
  g.fillRect(0, 0, L.w, L.h);
  g.fillStyle = g.strokeStyle = "rgb(0 104 190)";
  g.fillRect(0, 0, L.tall ? L.w : BAND, L.tall ? BAND : L.h);
  g.lineWidth = 15;
  g.beginPath();
  g.arc(L.hole.x, L.hole.y, L.hole.r + 7, 0, 7);
  g.stroke();
  g.fillStyle = "rgb(0 200 0)"; // the words on the foil are plain ink
  bandWords(g, L);

  const [feel, f] = sheet(L.w * k, L.h * k);
  const grain = f.createImageData(feel.width, feel.height);
  for (let i = 0; i < grain.data.length; i += 4) {
    const v = 118 + Math.random() * 14;
    grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = v;
    grain.data[i + 3] = 255;
  }
  f.putImageData(grain, 0, 0);
  f.scale(k, k);
  f.fillStyle = f.strokeStyle = "rgb(190 190 190)";
  f.fillRect(0, 0, L.tall ? L.w : BAND, L.tall ? BAND : L.h);
  f.lineWidth = 15;
  f.beginPath();
  f.arc(L.hole.x, L.hole.y, L.hole.r + 7, 0, 7);
  f.stroke();
  return [shine, feel];
}

/** The poster Akshat sends. */
function printPhoto() {
  const [c, g] = sheet(500, 664);
  g.fillStyle = token("--photo-edge");
  g.fillRect(0, 0, 500, 664);
  g.save();
  g.beginPath();
  g.rect(22, 22, 456, 620);
  g.clip();
  g.fillStyle = token("--poster");
  g.fillRect(0, 0, 500, 664);
  g.fillStyle = token("--poster-ink");
  g.translate(356, 560);
  g.globalAlpha = 0.16;
  for (let i = 0; i < 22; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 900, (i / 22) * Math.PI * 2, ((i + 0.5) / 22) * Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(0, 0, 112, 0, 7);
  g.fill();
  g.restore();
  g.fillStyle = token("--poster-ink");
  write(g, "College", 50, 134, 104, { weight: 700, wide: true });
  write(g, "Fest", 50, 226, 104, { weight: 700, wide: true });
  write(g, "9 January", 54, 318, 47, { weight: 560 });
  write(g, "Main ground", 54, 374, 47, { weight: 560 });
  return c;
}

function printTick() {
  const [c, g] = sheet(96, 96);
  g.fillStyle = token("--stamp-ink");
  g.beginPath();
  g.arc(48, 48, 46, 0, 7);
  g.fill();
  g.strokeStyle = token("--photo-edge");
  g.lineWidth = 11;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  g.moveTo(28, 50);
  g.lineTo(43, 65);
  g.lineTo(69, 34);
  g.stroke();
  return c;
}

/** A rubber stamp: solid ink with small gaps, as real ones have. */
function printStamp() {
  const [c, g] = sheet(600, 320);
  g.strokeStyle = g.fillStyle = token("--stamp-ink");
  g.lineWidth = 16;
  g.beginPath();
  g.roundRect(20, 20, 560, 280, 44);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(42, 42, 516, 236, 28);
  g.stroke();
  write(g, "Paid", 300, 224, 210, { weight: 700, wide: true, align: "center" });
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 900; i++) {
    g.globalAlpha = Math.random() * 0.6;
    g.beginPath();
    g.arc(Math.random() * 600, Math.random() * 320, Math.random() * 3.4, 0, 7);
    g.fill();
  }
  return c;
}

const YOU = [[8, 46, 20, 20, 44, 10, 56, 30, 42, 66, 20, 96, 8, 84, 34, 62, 70, 50, 92, 26, 88, 14, 78, 30, 74, 66, 82, 78, 98, 60, 108, 50, 106, 72, 116, 74, 130, 54, 132, 74, 142, 72, 154, 52, 158, 74, 176, 66, 212, 58, 272, 62]];
const THEM = [
  [6, 90, 24, 58, 48, 14, 54, 12, 56, 44, 62, 84, 54, 74, 24, 62, 40, 56, 74, 62, 90, 36, 98, 10, 90, 12, 84, 50, 82, 84, 88, 64, 102, 54, 102, 64, 90, 68, 104, 80, 116, 80, 128, 58, 130, 72, 120, 84, 134, 80, 148, 46, 156, 10, 148, 14, 142, 56, 140, 84, 148, 64, 158, 60, 160, 80, 170, 78, 188, 60, 176, 58, 170, 74, 180, 82, 190, 62, 192, 80, 202, 74, 212, 46, 218, 22, 212, 54, 214, 80, 230, 76, 280, 60],
  [196, 40, 218, 34, 248, 32],
];

/** Handwriting where every point knows when it is written, so it can be drawn stroke by stroke. */
function sign(strokes: number[][], b: Box) {
  const [c, g] = sheet(b.w * 2, b.h * 2);
  const k = Math.min((b.w * 2) / 292, (b.h * 2) / 104);
  g.scale(k, k);
  g.lineCap = g.lineJoin = "round";
  const lines = strokes.map((s) => new T.SplineCurve(Array.from({ length: s.length / 2 }, (_, i) => new T.Vector2(s[i * 2], s[i * 2 + 1]))).getSpacedPoints(s.length * 6));
  const total = lines.reduce((n, l) => n + l.length, 0);
  let done = 0;
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const speed = line[i].distanceTo(line[Math.max(0, i - 3)]);
      g.lineWidth = 3.7 - Math.min(1.5, speed * 0.16);
      g.strokeStyle = `rgb(${Math.round((done++ / total) * 250)} 0 0)`;
      g.beginPath();
      g.moveTo(line[i - 1].x, line[i - 1].y);
      g.lineTo(line[i].x, line[i].y);
      g.stroke();
    }
  return c;
}

/** The dark, blurred shape under a piece of paper. */
function shadowOf(b: Box, hole?: Layout["hole"]) {
  const pad = 130;
  const [c, g] = sheet((b.w + pad * 2) / 4, (b.h + pad * 2) / 4);
  g.filter = "blur(12px)";
  g.fillRect(pad / 4, pad / 4, b.w / 4, b.h / 4);
  if (hole) {
    g.globalCompositeOperation = "destination-out"; // light comes through the hole
    g.beginPath();
    g.arc((hole.x + pad) / 4, (hole.y + pad - 20) / 4, (hole.r + 26) / 4, 0, 7);
    g.fill();
  }
  return { map: picture(c, true), box: { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 } };
}

// Bends flat paper: the whole ticket curves along its length, and the stub opens along the tear line.
const BEND = /* glsl */ `
uniform float uCurl, uOpen, uStub, uTall, uTear, uLong, uShort, uTime;
vec3 paper(vec3 p) {
  vec2 a = uTall > 0.5 ? vec2(-p.y, -p.x) : p.xy; // along the ticket, along the tear
  float z = p.z;
  float torn = uStub * smoothstep(0.0, 0.62, a.y / uShort - 0.5 + uOpen * 1.62);
  float off = max(0.0, a.x - uTear);
  float lift = torn * (0.62 + 0.5 * sin(uOpen * 3.1416));
  a.x += torn * torn * (a.y / uShort + 0.5) * uShort * 0.07 - off * (1.0 - cos(lift));
  z += off * sin(lift) * 0.62;
  z += sin(a.x * 0.0036 + uTime * 0.8) * 5.0 + sin(a.y * 0.006 + a.x * 0.002 - uTime * 0.6) * 3.0;
  float k = uCurl / uLong + 0.00001;
  float t = a.x * k;
  a.x = sin(t) / k - sin(t) * z;
  z = (1.0 - cos(t)) / k + cos(t) * z;
  return uTall > 0.5 ? vec3(-a.y, -a.x, z) : vec3(a, z);
}
vec3 paperNormal(vec3 p) {
  vec3 o = paper(p);
  return normalize(cross(paper(p + vec3(3.0, 0.0, 0.0)) - o, paper(p + vec3(0.0, 3.0, 0.0)) - o));
}`;

type Uniforms = Record<string, T.IUniform<number>>;

export type Ticket = ReturnType<typeof printTicket>;

/** A real-looking paper ticket for one deal. Its size is in its own units; scale `group` to fit. */
export function printTicket(tall: boolean) {
  const L = tall ? TALL : WIDE;
  const long = tall ? L.h : L.w;
  const short = tall ? L.w : L.h;
  const shared: Uniforms = { uCurl: { value: 0 }, uTime: { value: 0 }, uTall: { value: tall ? 1 : 0 }, uTear: { value: L.tear - long / 2 }, uLong: { value: long }, uShort: { value: short } };
  const mainBend: Uniforms = { ...shared, uOpen: { value: 0 }, uStub: { value: 0 } };
  const stubBend: Uniforms = { ...shared, uOpen: { value: 0 }, uStub: { value: 1 } };

  /** Makes a material follow the paper. `ink` can add to how it is coloured. */
  function follow<M extends T.Material>(m: M, bend: Uniforms, ink = "", more: Uniforms = {}) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, bend, more);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\n${BEND}`)
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = paperNormal(position);")
        .replace("#include <begin_vertex>", "vec3 transformed = paper(position);");
      const names = Object.keys(more).map((n) => `uniform float ${n};`).join("\n");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${names}`).replace("#include <map_fragment>", `#include <map_fragment>\n${ink}`);
    };
    m.customProgramCacheKey = () => ink;
    return m;
  }
  /** A flat piece at a place on the ticket. It shows its own drawing, or its part of the ticket's. */
  function piece(b: Box, z: number, whole: boolean, m: T.Material, nx = 24, ny = 10) {
    const g = new T.PlaneGeometry(b.w, b.h, nx, ny);
    g.translate(b.x + b.w / 2 - L.w / 2, L.h / 2 - b.y - b.h / 2, z);
    if (whole) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / L.w + 0.5, p.getY(i) / L.h + 0.5);
    }
    return new T.Mesh(g, m);
  }

  const map = picture(printPaper(L), true);
  const [shine, feel] = printFinish(L).map((c) => picture(c, false));
  const back = "if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.86, 0.85, 0.92);";
  const paperLook = { map, roughnessMap: shine, metalnessMap: shine, roughness: 1, metalness: 1, bumpMap: feel, bumpScale: 1.1, side: T.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, premultipliedAlpha: true, envMapIntensity: 1, toneMapped: false };
  const under = { map, color: colour("--paper-edge"), alphaTest: 0.5, alphaToCoverage: true, premultipliedAlpha: true, toneMapped: false };

  const mainBox: Box = tall ? { x: 0, y: 0, w: L.w, h: L.tear } : { x: 0, y: 0, w: L.tear, h: L.h };
  const stubBox: Box = tall ? { x: 0, y: L.tear, w: L.w, h: L.h - L.tear } : { x: L.tear, y: 0, w: L.w - L.tear, h: L.h };
  const group = new T.Group();
  const stub = new T.Group(); // turns around the end of the tear
  const stubIn = new T.Group();
  const pivot = tall ? new T.Vector3(L.w / 2, L.h / 2 - L.tear, 0) : new T.Vector3(L.tear - L.w / 2, -L.h / 2, 0);
  stubIn.position.copy(pivot).negate();
  stub.add(stubIn);
  group.add(stub);

  const shadows: T.MeshBasicMaterial[] = [];
  for (const [box, bend, into] of [[mainBox, mainBend, group], [stubBox, stubBend, stubIn]] as const) {
    const s = shadowOf(box, into === group ? L.hole : undefined);
    const dark = new T.MeshBasicMaterial({ map: s.map, transparent: true, depthWrite: false });
    shadows.push(dark);
    const shadow = piece(s.box, -70, false, follow(dark, bend), 24, 8);
    shadow.position.set(6, -34, 0);
    shadow.renderOrder = -1;
    const sides = tall ? [12, 40] : [48, 12];
    const flat = new T.MeshBasicMaterial(under);
    const layer = piece(box, -3.4, true, follow(flat, bend), sides[0], sides[1]); // the card's thickness
    into.add(shadow, layer, piece(box, 0, true, follow(new T.MeshStandardMaterial(paperLook), bend, back), sides[0], sides[1]));
  }

  const inks = ([[YOU, L.you], [THEM, L.them]] as const).map(([strokes, b]) => {
    const drawn = { value: 0 };
    const m = new T.MeshBasicMaterial({ map: picture(sign(strokes, b), false), transparent: true, depthWrite: false, toneMapped: false });
    const [r, gr, bl] = colour("--pen").toArray();
    follow(m, mainBend, `diffuseColor = vec4(${r.toFixed(3)}, ${gr.toFixed(3)}, ${bl.toFixed(3)}, sampledDiffuseColor.a * step(sampledDiffuseColor.r, uDrawn));`, { uDrawn: drawn });
    group.add(piece({ ...b, y: b.y + 12 }, 1.6, false, m, 8, 2));
    return drawn;
  });

  // the photo, a scanning light that passes over it, and two ticks for what it found
  const photo = new T.Group();
  const scan = { value: 0 };
  const grown: Box = { x: L.photo.x - 10, y: L.photo.y - 12, w: L.photo.w + 20, h: L.photo.h + 24 };
  const glossy = new T.MeshStandardMaterial({ map: picture(printPhoto(), true), roughness: 0.5, metalness: 0, envMapIntensity: 1, toneMapped: false });
  follow(glossy, mainBend, "float line = 1.0 - uScan * 1.3 + 0.15; float near = vMapUv.y - line; diffuseColor.rgb += (step(0.0, uScan - 0.001) * step(uScan, 0.999)) * (vec3(0.9) * smoothstep(0.012, 0.0, abs(near)) + vec3(0.55) * smoothstep(0.26, 0.0, near) * step(0.0, near));", { uScan: scan });
  photo.add(piece(grown, 5, false, glossy, 6, 6));
  const tickMap = picture(printTick(), true);
  const ticks = [0.445, 0.53].map((at) => {
    const size = L.photo.w * 0.2;
    const m = new T.MeshBasicMaterial({ map: tickMap, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = piece({ x: grown.x + grown.w - size * 1.5, y: grown.y + grown.h * at - size * 0.62, w: size, h: size }, 8, false, follow(m, mainBend), 1, 1);
    mesh.geometry.computeBoundingBox();
    photo.add(mesh);
    return { mesh, middle: mesh.geometry.boundingBox!.getCenter(new T.Vector3()) };
  });
  group.add(photo);
  const photoAt = new T.Vector3(L.photo.x + L.photo.w / 2 - L.w / 2, L.h / 2 - L.photo.y - L.photo.h / 2, 0);

  const stampInk = new T.MeshBasicMaterial({ map: picture(printStamp(), true), transparent: true, depthWrite: false, toneMapped: false });
  const stamp = piece(L.stamp, 12, false, follow(stampInk, stubBend), 16, 10);
  const stampAt = new T.Vector3(L.stamp.x + L.stamp.w / 2 - L.w / 2, L.h / 2 - L.stamp.y - L.stamp.h / 2, 0);
  stubIn.add(stamp);

  /** Turns and grows a piece around its own middle, though it is drawn in the ticket's units. */
  const place = (o: T.Object3D, middle: T.Vector3, scale: number, turn: number) => {
    o.scale.setScalar(scale);
    o.rotation.z = turn;
    o.position.copy(middle).sub(middle.clone().multiplyScalar(scale).applyAxisAngle(new T.Vector3(0, 0, 1), turn));
  };

  const holeAt = new T.Vector2(L.hole.x - L.w / 2, L.h / 2 - L.hole.y);
  return {
    group,
    w: L.w,
    h: L.h,
    holeR: L.hole.r,
    /** Shows the deal at `p`, from 0 to 1. `arrived` is how far the ticket has come onto the screen. */
    show(p: number, arrived: number, time: number, shade: number) {
      shared.uTime.value = time;
      shared.uCurl.value = -0.34 + (1 - out(arrived)) * 1.5;
      inks[0].value = span(p, WHEN.signYou);
      inks[1].value = span(p, WHEN.signThem);

      const landed = out(span(p, WHEN.photo));
      const away = 1 - landed;
      photo.visible = p > WHEN.photo[0];
      photo.rotation.set(away * 0.9, away * -0.7, 0.045 + away * 0.8);
      photo.position.copy(photoAt).sub(photoAt.clone().applyEuler(photo.rotation));
      photo.position.x += away * -320;
      photo.position.y += away * 620;
      photo.position.z += away * 700;
      scan.value = span(p, WHEN.scan);
      ticks.forEach((t, i) => {
        const pop = part(p, WHEN.scan[0] + 0.045 + i * 0.022, WHEN.scan[0] + 0.062 + i * 0.022);
        t.mesh.visible = pop > 0;
        (t.mesh.material as T.MeshBasicMaterial).opacity = pop;
        place(t.mesh, t.middle, 1 + (1 - pop) * 1.2, 0);
      });

      stubBend.uOpen.value = span(p, WHEN.tear);
      const free = soft(span(p, WHEN.free));
      stub.position.copy(pivot);
      if (tall) {
        stub.position.add(new T.Vector3(free * -10, free * -30, free * 60));
        stub.rotation.set(free * 0.3, 0, free * 0.085);
      } else {
        stub.position.add(new T.Vector3(free * 92, free * -26, free * 110));
        stub.rotation.set(free * 0.1, free * -0.34, free * -0.12);
      }
      const pressed = span(p, WHEN.stamp);
      stamp.visible = pressed > 0;
      stampInk.opacity = Math.min(1, pressed * 2) * 0.94;
      place(stamp, stampAt, 1 + (1 - out(pressed)) * 1.3, 0.2);
      shadows[0].opacity = shade * (0.4 + 0.6 * arrived);
      shadows[1].opacity = shade * (0.4 + 0.6 * arrived) * (1 - free * 0.25);
    },
    /** Where the coin sits: the middle of the hole, and which way the paper faces there. */
    hole(at: T.Vector3, facing: T.Quaternion) {
      const [a, b] = tall ? [-holeAt.y, -holeAt.x] : [holeAt.x, holeAt.y];
      const k = shared.uCurl.value / long + 0.00001;
      const [x, z] = [Math.sin(a * k) / k, (1 - Math.cos(a * k)) / k];
      if (tall) at.set(-b, -x, z);
      else at.set(x, b, z);
      group.localToWorld(at);
      facing.setFromAxisAngle(tall ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), -a * k).premultiply(group.quaternion);
    },
    /** A point beside the torn stub, for the coin when it leaves. */
    beside(at: T.Vector3) {
      if (tall) return void group.localToWorld(at.set(L.w * 0.47, L.h / 2 - L.hole.y + 190, 200)); // no room beside it on a phone, so it stays near its hole
      at.set(L.w * 0.5 + 40, L.h * 0.32, 200).sub(pivot);
      stub.updateWorldMatrix(true, false);
      stub.localToWorld(at);
    },
    dispose: () => wipe(group),
  };
}
