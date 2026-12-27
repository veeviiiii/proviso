import * as T from "three";

// Things every 3D object needs: the app's colours, blank sheets to draw on, and a photo studio to reflect.

let pen: CanvasRenderingContext2D | null = null;
export const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
/** A colour from globals.css, ready for three.js. */
export function colour(name: string) {
  pen ??= document.createElement("canvas").getContext("2d")!;
  pen.fillStyle = token(name);
  return new T.Color(String(pen.fillStyle));
}
export function rgb(name: string) {
  const n = colour(name).getHex();
  return [n >> 16, (n >> 8) & 255, n & 255] as const;
}

export type Pen = CanvasRenderingContext2D;
export function sheet(w: number, h: number): [HTMLCanvasElement, Pen] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d", { willReadFrequently: true })!];
}

/** Turns a drawing into something three.js can put on a surface. `seen` is for drawings that are colours. */
export function picture(canvas: HTMLCanvasElement, seen: boolean) {
  const t = new T.CanvasTexture(canvas);
  if (seen) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function write(g: Pen, words: string, x: number, y: number, size: number, o: { weight?: number; wide?: boolean; align?: CanvasTextAlign } = {}) {
  g.font = `${o.weight ?? 440} ${size}px "Anek"`;
  g.fontStretch = o.wide ? "expanded" : "normal";
  g.letterSpacing = o.wide ? `${-size * 0.03}px` : "0px";
  g.textAlign = o.align ?? "left";
  g.textBaseline = "alphabetic";
  g.fillText(words, x, y);
}

/** Waits for the app's font, because drawings can't change after they are made. */
export const fontReady = () => Promise.all([document.fonts.load('600 200px "Anek"', "₹"), document.fonts.load('600 60px "Anek"')]).then(() => {}, () => {});

/** A photo studio: one big soft light, one thin violet strip, and low fills. Metal reflects it. `walls` is the colour of the room. */
export function studio(r: T.WebGLRenderer, walls: string) {
  const room = new T.Scene();
  room.background = colour(walls);
  const lamp = (w: number, h: number, c: T.Color, power: number, at: [number, number, number]) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c.clone().multiplyScalar(power), side: T.DoubleSide }));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  const white = new T.Color(1, 1, 1);
  lamp(5, 3, white, 9, [-5, 5, 4]);
  lamp(0.7, 8, colour("--metal-3b"), 16, [6, 0, 2.5]);
  lamp(7, 0.6, white, 5, [1, -5, 4]);
  lamp(2, 2, colour("--coin-held"), 3, [2, 3, 7]);
  const maker = new T.PMREMGenerator(r);
  const light = maker.fromScene(room, 0.02);
  wipe(room);
  maker.dispose();
  return light;
}

/** Frees everything an object uses on the graphics card. */
export function wipe(o: T.Object3D) {
  o.traverse((m) => {
    if (!(m instanceof T.Mesh)) return;
    m.geometry.dispose();
    for (const mat of [m.material].flat() as T.Material[]) {
      for (const v of Object.values(mat)) if (v instanceof T.Texture) v.dispose();
      mat.dispose();
    }
  });
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** How far `p` is from a to b, from 0 to 1. */
export const part = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export const soft = (t: number) => t * t * (3 - 2 * t);
export const out = (t: number) => 1 - (1 - t) ** 3;
