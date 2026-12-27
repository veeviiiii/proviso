import * as T from "three";
import { mintCoin } from "./coin";
import { stackCoins } from "./pile";
import { clamp, colour, fontReady, mix, picture, sheet, soft, studio, token, wipe } from "./studio";
import { printTicket, type Ticket, WHEN } from "./ticket";

/** How far the ticket's story has come, from 0 to 1, while it stays pinned to the screen. */
export function storyAt(section: HTMLElement) {
  const box = section.getBoundingClientRect();
  return clamp(-box.top / Math.max(1, box.height - section.firstElementChild!.clientHeight));
}

type Pose = { at: T.Vector3; facing: T.Quaternion; r: number };
type Stop = { from: () => number; pose: (p: Pose) => void; side: 0 | 1 | null };

const facingOf = (x: number, y: number, z: number) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
const Y = new T.Vector3(0, 1, 0);
const X = new T.Vector3(1, 0, 0);

/** The one 3D scene behind the front page. A coin travels through it as the page scrolls. One unit is one pixel. */
export async function raise(root: HTMLElement, box: HTMLElement, button: HTMLElement) {
  await fontReady();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  let sharp = Math.min(devicePixelRatio, 1.5);
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.15;
  const scene = new T.Scene();
  const light = studio(r, "--paper-room");
  scene.environment = light.texture; // the coin has its own, which follows the theme
  let coinLight: ReturnType<typeof studio> | null = null;
  const cam = new T.PerspectiveCamera(24, 1, 50, 9000);
  const sun = new T.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, 4, 3);
  scene.add(sun);

  const find = (q: string) => root.querySelector<HTMLElement>(q)!;
  const story = find("#how");
  const spots = { hero: find("[data-spot=hero]"), say: find("[data-spot=say]"), ticket: find("[data-spot=ticket]"), last: find("[data-spot=last]") };
  const money = find("#money");
  const till = find("[data-pile]");

  const { coin, dress, dispose: melt } = mintCoin();
  const big = coin.clone();
  scene.add(big);
  const pile = stackCoins(coin, [...root.querySelectorAll<HTMLElement>("[data-pile]")]);
  scene.add(pile.group);

  // a soft shadow under the coin, and a large engraved rosette turning slowly behind it at the top of the page
  const [sc, sg] = sheet(256, 256);
  sg.filter = "blur(16px)";
  sg.beginPath();
  sg.arc(128, 128, 84, 0, 7);
  sg.fill();
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: picture(sc, true), transparent: true, depthWrite: false }));
  shadow.renderOrder = -2;
  const [rc, rg] = sheet(1400, 1400);
  rg.translate(700, 700);
  rg.strokeStyle = "white";
  rg.lineWidth = 1.7;
  for (let k = 0; k < 40; k++) {
    rg.beginPath();
    for (let i = 0; i <= 1200; i++) {
      const t = (i / 1200) * Math.PI * 2;
      const R = 560 + 120 * Math.sin(t * 16 + (k * Math.PI) / 20) * Math.cos(t * 4 + k * 0.03);
      rg.lineTo(Math.cos(t) * R, Math.sin(t) * R);
    }
    rg.stroke();
  }
  const rosette = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: picture(rc, true), transparent: true, depthWrite: false, toneMapped: false }));
  rosette.renderOrder = -3;
  scene.add(shadow, rosette);

  let W = 1;
  let H = 1;
  let paper: Ticket | null = null;
  let shade = 0.5;
  const toStage = (x: number, y: number, at: T.Vector3) => at.set(x - W / 2, H / 2 - y, 0);

  function theme() {
    const old = coinLight;
    coinLight = studio(r, "--coin-room");
    dress(coinLight.texture);
    old?.dispose();
    shade = Number(token("--shadow")) || 0.4;
    const m = rosette.material;
    m.color.copy(colour("--pattern"));
    m.opacity = (Number(token("--pattern-strength")) || 0.05) * 1.9;
  }
  function fit() {
    W = box.clientWidth;
    H = box.clientHeight;
    r.setPixelRatio(sharp);
    r.setSize(W, H);
    cam.aspect = W / H;
    cam.position.z = H / 2 / Math.tan((12 * Math.PI) / 180);
    cam.updateProjectionMatrix();
    const place = spots.ticket;
    const tall = place.clientWidth < place.clientHeight * 1.15;
    if (paper && tall === paper.h > paper.w) return;
    if (paper) {
      scene.remove(paper.group);
      paper.dispose();
    }
    paper = printTicket(tall);
    scene.add(paper.group);
  }
  theme();
  fit();
  box.append(r.domElement);

  // The coin's stops on its way down the page. `from` is the scroll position where it should be there.
  const pageTop = (el: HTMLElement) => el.getBoundingClientRect().top + scrollY;
  const inStory = (p: number) => () => pageTop(story) + p * (story.offsetHeight - story.firstElementChild!.clientHeight);
  const centred = (el: HTMLElement) => () => pageTop(el) + el.offsetHeight / 2 - innerHeight / 2;
  const onSpot = (el: HTMLElement, x: number, y: number, z: number) => {
    const facing = facingOf(x, y, z);
    return (p: Pose) => {
      const b = el.getBoundingClientRect();
      toStage(b.left + b.width / 2, b.top + b.height / 2, p.at);
      p.facing.copy(facing);
      p.r = b.width / 2;
    };
  };
  const inHole = (p: Pose) => {
    paper!.hole(p.at, p.facing);
    p.r = (paper!.holeR - 3) * paper!.group.scale.x;
  };
  const onPile = (p: Pose) => {
    pile.top(p.at, p.facing);
    p.r = pile.radius;
  };
  /** The scroll position where the bottom of the boxes is this far down the screen. */
  const tillAt = (screen: number) => pageTop(till) + till.offsetHeight - innerHeight * screen;
  const stops: Stop[] = [
    { from: () => 0, pose: onSpot(spots.hero, 0.2, -0.5, -0.12), side: null },
    { from: centred(spots.say), pose: onSpot(spots.say, 0.12, 0.5, 0.1), side: null },
    {
      from: inStory(0.1), // waiting above the ticket, close to you
      pose: (p) => {
        inHole(p);
        p.at.add(new T.Vector3(paper!.w * 0.1 * paper!.group.scale.x, paper!.h * (paper!.h > paper!.w ? 0.5 : 0.56) * paper!.group.scale.x, 260));
        p.facing.copy(facingOf(0.3, -0.5, 0));
        p.r *= 0.92;
      },
      side: 0,
    },
    { from: inStory(WHEN.coin[1]), pose: inHole, side: 0 },
    { from: inStory(WHEN.free[0]), pose: inHole, side: 0 },
    {
      from: inStory(WHEN.free[1] + 0.015),
      pose: (p) => {
        inHole(p);
        paper!.beside(p.at);
        p.at.x = Math.min(p.at.x, W / 2 - p.r - 14);
        p.facing.copy(facingOf(0.16, -0.42, 0.1));
      },
      side: 1,
    },
    // On top of the stack for as long as the stack is on screen. The pile turns it over by itself.
    { from: () => Math.max(tillAt(0.97), inStory(1)() + innerHeight * 0.35), pose: onPile, side: 0 },
    { from: () => Math.max(tillAt(0.36), inStory(1)() + innerHeight * 0.5), pose: onPile, side: 0 },
    { from: centred(spots.last), pose: onSpot(spots.last, 0.16, -0.42, -0.1), side: null },
  ];

  let s = scrollY;
  let halfTurns = 0; // how often it has been flipped: even shows "held", odd shows "paid"
  let turn = 0;
  let speed = 0;
  let toss = 0;
  let [mx, my, px, py] = [0, 0, 0, 0];
  let was = 0;
  let slow = 0;
  const point = (e: PointerEvent) => {
    mx = e.clientX / W - 0.5;
    my = e.clientY / H - 0.5;
  };
  const [A, B, now]: Pose[] = [0, 0, 0].map(() => ({ at: new T.Vector3(), facing: new T.Quaternion(), r: 1 }));
  const extra = new T.Quaternion();
  const screen = new T.Vector3();

  function frame(ms: number) {
    const real = ms - was;
    const dt = Math.min(0.04, real / 1000);
    was = ms;
    // On slower computers, draw fewer pixels rather than fewer frames.
    slow = real > 23 && real < 200 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 40 && sharp > 0.75) {
      sharp = Math.max(0.75, sharp - 0.25);
      slow = 0;
      r.setPixelRatio(sharp);
    }
    const f = 1 - Math.exp(-dt * 3.6);
    px += (mx - px) * f;
    py += (my - py) * f;
    s = still ? scrollY : s + (scrollY - s) * (1 - Math.exp(-dt * 8)); // follows the scroll softly
    const time = still ? 0 : ms / 1000;

    // the ticket
    const spot = spots.ticket.getBoundingClientRect();
    const g = paper!.group;
    g.visible = spot.bottom > -H * 0.3 && spot.top < H * 1.3;
    if (g.visible) {
      const height = story.offsetHeight - story.firstElementChild!.clientHeight;
      const p = still ? 1 : clamp((s - pageTop(story)) / Math.max(1, height));
      const arrived = still ? 1 : clamp(1 - (pageTop(story) - s) / (H * 0.95));
      const scale = Math.min(spot.width / paper!.w, spot.height / paper!.h);
      const knock = p > WHEN.coin[1] ? Math.exp((WHEN.coin[1] - p) * 60) * Math.sin((p - WHEN.coin[1]) * 190) * 0.05 : 0; // the coin landing
      g.scale.setScalar(scale);
      toStage(spot.left + spot.width / 2, spot.top + spot.height / 2, g.position);
      const lie = 1 - soft(arrived);
      g.position.y -= lie * H * 0.34; // comes up from below, clear of the heading
      g.rotation.set(-0.1 - lie * 0.95 + py * 0.16 + knock, px * 0.26 + lie * 0.3 + (p - 0.5) * -0.12, lie * -0.16 + 0.006 + knock * 0.3);
      g.updateMatrixWorld(true);
      paper!.show(p, arrived, time, shade);
    }

    // the coins in the piles
    pile.update(still ? 1 : dt, Number(money.dataset.ending) || 0, H, shade, toStage);

    // the big coin, between the two stops it is nearest to
    const end = document.documentElement.scrollHeight - innerHeight;
    const from = stops.map((x) => Math.min(end, x.from()));
    let i = 0;
    while (i < stops.length - 2 && s >= from[i + 1]) i++;
    const t = soft(clamp((s - from[i]) / Math.max(1, from[i + 1] - from[i])));
    stops[i].pose(A);
    stops[i + 1].pose(B);
    const resting = stops[i].pose === stops[i + 1].pose;
    now.at.lerpVectors(A.at, B.at, t);
    now.facing.slerpQuaternions(A.facing, B.facing, t);
    now.r = mix(A.r, B.r, t);
    const hop = Math.sin(Math.PI * t);
    if (!resting) {
      now.at.z += hop * 190;
      now.r *= 1 - 0.1 * hop;
    }
    const side = t < 0.5 ? stops[i].side : stops[i + 1].side;
    const inPile = mix(Number(stops[i].pose === onPile), Number(stops[i + 1].pose === onPile), t);
    const wanted = (side === null ? halfTurns : Math.round(turn / Math.PI / 2) * 2 + side) * Math.PI;
    if (still) turn = wanted;
    else {
      speed += ((wanted - turn) * 46 - speed * 9) * dt;
      turn += speed * dt;
    }
    toss = Math.max(0, toss - dt / 0.8);
    const up = toss > 0 ? Math.sin(Math.PI * (1 - toss)) : 0;
    const idle = still ? 0 : side === null ? 1 - inPile : resting ? 0 : hop * 0.5;
    big.position.copy(now.at);
    big.position.y += up * now.r * 0.42 + Math.sin(ms / 1500) * now.r * 0.018 * idle;
    big.position.z += up * now.r * 0.8;
    big.quaternion.copy(now.facing);
    big.quaternion.multiply(extra.setFromAxisAngle(X, (py * 0.45 + Math.sin(ms / 1900) * 0.05) * idle + up * 0.8));
    big.quaternion.multiply(extra.setFromAxisAngle(Y, turn + (px * 0.6 + Math.sin(ms / 2300) * 0.13) * idle + (resting || still ? 0 : t * Math.PI * 2)));
    big.scale.setScalar(now.r);

    const free = side === null ? 1 - inPile : 0;
    shadow.position.set(big.position.x + now.r * 0.05, now.at.y - now.r * 0.16, big.position.z - now.r * 1.4);
    shadow.scale.setScalar(now.r * 3.3);
    shadow.material.opacity += (free * shade * 0.85 * (1 - up * 0.4) - shadow.material.opacity) * Math.min(1, dt * 6);
    const hero = spots.hero.getBoundingClientRect();
    rosette.visible = hero.bottom > -hero.height * 0.3;
    toStage(hero.left + hero.width / 2, hero.top + hero.height / 2, rosette.position);
    rosette.position.z = -260;
    rosette.scale.setScalar(hero.width * 2.05);
    rosette.rotation.z = time * 0.02 + s * 0.0006;

    // the part of the page you can click is always exactly over the coin
    screen.copy(now.at).project(cam);
    const size = (now.r * 2 * cam.position.z) / (cam.position.z - now.at.z);
    button.style.transform = `translate3d(${((screen.x + 1) * W - size) / 2}px,${((1 - screen.y) * H - size) / 2}px,0)`;
    button.style.width = button.style.height = `${size}px`;
    r.render(scene, cam);
  }

  const watch = new ResizeObserver(fit);
  watch.observe(box);
  addEventListener("proviso:theme", theme);
  if (!still) addEventListener("pointermove", point, { passive: true });
  r.setAnimationLoop(frame);
  box.dataset.ready = "true";

  return {
    flip() {
      halfTurns += 3;
      if (!still) toss = 1;
    },
    stop() {
      r.setAnimationLoop(null);
      watch.disconnect();
      removeEventListener("proviso:theme", theme);
      removeEventListener("pointermove", point);
      pile.dispose();
      paper?.dispose();
      wipe(shadow);
      wipe(rosette);
      melt();
      light.dispose();
      coinLight?.dispose();
      r.dispose();
      r.forceContextLoss();
      r.domElement.remove();
    },
  };
}
