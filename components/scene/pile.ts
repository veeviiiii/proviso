import * as T from "three";
import { THICK } from "./coin";
import { SPLITS } from "./splits";
import { clamp, mix, out, sheet, soft, picture, wipe } from "./studio";

const TILT = (22 * Math.PI) / 180; // you look down on the piles a little
const UP = new T.Vector3(0, Math.cos(TILT), Math.sin(TILT));

function seat(ending: number, coin: number) {
  let row = coin;
  for (let column = 0; column < 3; column++) {
    if (row < SPLITS[ending][column]) return { column, row };
    row -= SPLITS[ending][column];
  }
  return { column: 2, row };
}

/** Ten coins that move between three places on the page. The tenth is the big coin itself. */
export function stackCoins(model: T.Group, places: HTMLElement[]) {
  const group = new T.Group();
  const coins = Array.from({ length: 9 }, () => {
    const c = model.clone();
    group.add(c);
    return c;
  });
  const [c, g] = sheet(128, 64);
  g.filter = "blur(7px)";
  g.beginPath();
  g.ellipse(64, 32, 44, 15, 0, 0, 7);
  g.fill();
  const dark = picture(c, true);
  const shadows = places.map(() => {
    const m = new T.Mesh(new T.PlaneGeometry(1, 0.5), new T.MeshBasicMaterial({ map: dark, transparent: true, depthWrite: false }));
    m.renderOrder = -1;
    group.add(m);
    return m;
  });

  let ending = 0;
  let drop = 0; // 0: all still above, 1: every coin has landed
  const fallOf = (i: number) => 1 - out(clamp(drop * 1.9 - i * 0.1)); // one after another
  const moves = Array.from({ length: 10 }, (_, i) => ({ from: seat(0, i), to: seat(0, i), t: 1, spin: (i * 2.4) % 6 }));
  const middles = places.map(() => new T.Vector3());
  let radius = 60;

  const centre = (s: { column: number; row: number }, at: T.Vector3) => at.copy(middles[s.column]).addScaledVector(UP, (s.row + 0.5) * radius * THICK * 1.03);
  const a = new T.Vector3();
  const b = new T.Vector3();
  const flip = new T.Quaternion();
  const lying = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -(Math.PI / 2 - TILT));
  const X = new T.Vector3(1, 0, 0);
  const Z = new T.Vector3(0, 0, 1);

  function pose(i: number, at: T.Vector3, facing: T.Quaternion) {
    const m = moves[i];
    const t = soft(clamp(m.t));
    at.lerpVectors(centre(m.from, a), centre(m.to, b), t);
    const far = Math.abs(m.to.column - m.from.column);
    at.addScaledVector(UP, Math.sin(Math.PI * t) * radius * (0.9 + far * 0.7));
    const [was, is] = [m.from.column === 2 ? 1 : 0, m.to.column === 2 ? 1 : 0]; // paid coins lie with the tick up
    facing.copy(lying).multiply(flip.setFromAxisAngle(X, Math.PI * (mix(was, is, t) + (far ? 2 * t : 0)))).multiply(flip.setFromAxisAngle(Z, m.spin));
  }

  return {
    group,
    get radius() {
      return radius;
    },
    /** Puts every coin where it belongs. `toStage` turns a spot on the page into a spot in the scene. */
    update(dt: number, chosen: number, H: number, shade: number, toStage: (x: number, y: number, at: T.Vector3) => void) {
      if (chosen !== ending) {
        ending = chosen;
        moves.forEach((m, i) => {
          m.from = m.t > 0.5 ? m.to : m.from;
          m.to = seat(ending, i);
          m.t = m.from.column === m.to.column && m.from.row === m.to.row ? 1 : -i * 0.07;
        });
      }
      let floor = 0;
      places.forEach((p, i) => {
        const box = p.getBoundingClientRect();
        radius = clamp(box.width * 0.36, 34, 84);
        floor = box.bottom;
        toStage(box.left + radius + 6, box.bottom - radius * Math.sin(TILT) - 6, middles[i]);
      });
      // They fall as soon as their boxes come into view. It runs on time and not on the scroll, so no coin is ever left hanging.
      if (floor > H * 1.35) drop = 0;
      else if (drop || floor < H * 1.12) drop = !drop && floor < H * 0.4 ? 1 : Math.min(1, drop + dt / 0.85);
      moves.forEach((m) => (m.t = Math.min(1, m.t + dt / 0.62)));
      coins.forEach((coin, i) => {
        pose(i, coin.position, coin.quaternion);
        const fall = fallOf(i);
        coin.position.addScaledVector(UP, fall * H * 0.5);
        coin.quaternion.multiply(flip.setFromAxisAngle(X, fall * 5));
        coin.scale.setScalar(radius);
        coin.visible = drop > 0;
      });
      shadows.forEach((s, i) => {
        const here = moves.filter((m) => (m.t > 0.5 ? m.to : m.from).column === i).length;
        s.position.copy(middles[i]).add(a.set(0, -radius * 0.06, -radius));
        s.scale.setScalar(radius * 3.1);
        const m = s.material;
        m.opacity += (Math.min(1, here / 4) * shade * drop - m.opacity) * Math.min(1, dt * 8);
      });
      group.visible = drop > 0 && floor > -H * 0.4;
    },
    /** Where the big coin rests: the top of the biggest pile. It waits just above until the others have landed. */
    top(at: T.Vector3, facing: T.Quaternion) {
      pose(9, at, facing);
      at.addScaledVector(UP, fallOf(9) * radius * 2.6);
    },
    dispose() {
      shadows.forEach((s) => wipe(s));
      group.clear();
    },
  };
}
