import * as T from "three";
import { colour, type Pen, picture, rgb, sheet, token, wipe } from "./studio";

const N = 1024;

/** Draws one face of the coin, then turns the drawing into raised metal. `dress` paints it in the colours of the theme. */
function strike(words: string, ink: string, middle: (g: Pen) => void) {
  const [drawing, g] = sheet(N, N);
  g.fillRect(0, 0, N, N); // black is the lowest metal, white the highest
  g.translate(N / 2, N / 2);
  // an engraved rosette, like on a banknote
  g.lineWidth = 2.2;
  g.strokeStyle = "rgb(74 74 74)";
  for (let k = 0; k < 14; k++) {
    g.beginPath();
    for (let a = 0; a <= 720; a++) {
      const t = (a / 720) * Math.PI * 2;
      const R = 316 + 34 * Math.sin(t * 18 + (k * Math.PI) / 7) * Math.cos(t * 3);
      g.lineTo(Math.cos(t) * R, Math.sin(t) * R);
    }
    g.stroke();
  }
  g.lineWidth = 5;
  g.strokeStyle = "rgb(154 154 154)";
  for (const R of [366, 272]) {
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.stroke();
  }
  // words around the rim, spread so they close the circle exactly
  g.fillStyle = g.strokeStyle = "white";
  g.font = '600 62px "Anek"';
  g.fontStretch = "expanded";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const total = [...words].reduce((x, ch) => x + g.measureText(ch).width + 7, 0);
  const scale = (Math.PI * 2) / total;
  let a = (-total * scale) / 2;
  for (const ch of words) {
    const w = (g.measureText(ch).width + 7) * scale;
    g.save();
    g.rotate(a + w / 2);
    g.fillText(ch, 0, -436);
    g.restore();
    a += w;
  }
  middle(g);

  const [, q] = sheet(N, N);
  q.filter = "blur(2px)";
  q.drawImage(drawing, 0, 0);
  const h = q.getImageData(0, 0, N, N).data;
  const raised = new Uint8Array(N * N).map((_, i) => h[i * 4]);
  const height = (x: number, y: number) => raised[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))] / 255;
  const [bumpy, bg] = sheet(N, N);
  const bumps = bg.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const dx = (height(x - 1, y) - height(x + 1, y)) * 3.4;
      const dy = (height(x, y + 1) - height(x, y - 1)) * 3.4;
      const l = Math.hypot(dx, dy, 1);
      bumps.data[i] = ((dx / l) * 0.5 + 0.5) * 255;
      bumps.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      bumps.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      bumps.data[i + 3] = 255;
    }
  bg.putImageData(bumps, 0, 0);

  const [painted, pg] = sheet(N, N);
  const paint = pg.createImageData(N, N);
  const map = picture(painted, true);
  const face = new T.MeshStandardMaterial({ map, normalMap: picture(bumpy, false), metalness: 0.92, roughness: 0.36, emissiveMap: map });
  function dress(room: T.Texture) {
    const [low, high] = [rgb("--coin-face"), rgb(ink)];
    raised.forEach((v, i) => {
      for (let k = 0; k < 3; k++) paint.data[i * 4 + k] = low[k] + ((high[k] - low[k]) * v) / 255;
      paint.data[i * 4 + 3] = 255;
    });
    pg.putImageData(paint, 0, 0);
    map.needsUpdate = true;
    face.emissive.copy(colour(ink));
    face.emissiveIntensity = Number(token("--coin-glow")) || 0;
    face.envMap = room;
  }
  return { face, dress };
}

/** The Proviso coin, 1 unit in radius. One side says held (₹), the other says paid (a tick). */
export function mintCoin() {
  const held = strike("HELD UNTIL THE WORK IS DONE  •  PROVISO  •  ", "--coin-held", (g) => {
    g.font = '600 440px "Anek"';
    g.fontStretch = "normal";
    g.fillText("₹", 0, 22);
  });
  const paid = strike("PAID BECAUSE THE WORK WAS DONE  •  PROVISO  •  ", "--coin-paid", (g) => {
    g.lineWidth = 66;
    g.beginPath();
    g.moveTo(-138, 2);
    g.lineTo(-38, 104);
    g.lineTo(146, -112);
    g.stroke();
  });
  const metal = new T.MeshStandardMaterial({ metalness: 1, roughness: 0.26, side: T.DoubleSide });

  const coin = new T.Group();
  const body = new T.Group();
  body.rotation.x = Math.PI / 2;
  const lip = [[0.9, 0.062], [0.908, 0.098], [0.925, 0.112], [0.972, 0.112], [0.998, 0.09]];
  for (const k of [1, -1]) body.add(new T.Mesh(new T.LatheGeometry(lip.map(([x, y]) => new T.Vector2(x, y * k)), 160), metal));
  const edge = new T.CylinderGeometry(1, 1, 0.18, 960, 1, true);
  const p = edge.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 - 0.014 * (0.5 + 0.5 * Math.cos(Math.atan2(p.getZ(i), p.getX(i)) * 160)); // the ridges
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  edge.computeVertexNormals();
  body.add(new T.Mesh(edge, metal));
  const disc = new T.CircleGeometry(0.905, 128);
  const front = new T.Mesh(disc, held.face);
  const back = new T.Mesh(disc, paid.face);
  front.position.z = 0.062;
  back.position.z = -0.062;
  back.rotation.y = Math.PI;
  coin.add(body, front, back);
  return {
    coin,
    /** Takes the colours of the theme that is on now, and the room the metal reflects. Copies of the coin change with it. */
    dress(room: T.Texture) {
      held.dress(room);
      paid.dress(room);
      metal.color.copy(colour("--coin-metal"));
      metal.envMap = room;
    },
    dispose: () => wipe(coin),
  };
}
/** Its thickness, when its radius is 1. */
export const THICK = 0.224;
