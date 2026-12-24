import geometry from "../config/hero-geometry.json";
import { BOND, type BondKey, pad, scissor, SHADE, strip } from "./data";

type Box = [number, number, number, number];
type Point = [number, number];
const box = geometry.box as unknown as Record<string, Box>;
const pts = geometry.pts as unknown as Record<string, Record<string, Point[]>>;
const TOTAL = 120;
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const px = (n: number) => `${n}px`;
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Maps a w by h element onto four projected corners, so text sits on the photographed surface. */
function quad(w: number, h: number, [a, b, c, d]: Point[]) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = [a, b, c, d];
  const [dx1, dx2, sx] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, sy] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const D = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / D;
  const k = (dx1 * sy - sx * dy1) / D;
  const m = [
    (x1 - x0 + g * x1) / w,
    (y1 - y0 + g * y1) / w,
    0,
    g / w,
    (x3 - x0 + k * x3) / h,
    (y3 - y0 + k * y3) / h,
    0,
    k / h,
    0,
    0,
    1,
    0,
    x0,
    y0,
    0,
    1,
  ];
  return `matrix3d(${m})`;
}

export type Hero = {
  /** Gets every picture of a bond ready to be drawn. False when one of them cannot be fetched. */
  prepare(k: BondKey): Promise<boolean>;
  /** Shows a prepared bond. The bond before it leaves to the left. */
  show(k: BondKey): void;
  amount(dollars: number): void;
  drag(on: boolean): void;
  /** Holds the scene at one second. The screenshot tool uses it. */
  seek(seconds: number): void;
};

/** One bond with its own pad, slice and scissors. Its pictures never change, so it can never show another bond. */
type Scene = { el: HTMLElement; part: Record<string, HTMLElement>; moves: Animation[]; pictures: HTMLImageElement[] };

// The scene, in seconds: the scissors arrive, cut, leave, the slice flies to the phone and comes back.
const BEGIN = -0.35;
const END = 7.2;
const CUT = [1.6, 6.5];
const RECEIVED = [3.25, 6.4];
const WAIT = 700;

/** Seconds at which to draw a movement. The browser fills the time between them by itself. */
function times(...spans: [number, number][]) {
  const all = [BEGIN];
  for (const [from, to] of spans) for (let t = from; t < to + 0.02; t += 1 / 30) all.push(Math.min(t, to));
  return [...all, END];
}
const offset = (t: number) => (t - BEGIN) / (END - BEGIN);

/** True once the picture can be drawn. A lost connection gets two more tries. */
async function load(image: HTMLImageElement) {
  for (let i = 0; i < 3; i++) {
    if (i) {
      await new Promise((r) => setTimeout(r, 1500 * i));
      const src = image.src;
      image.removeAttribute("src");
      image.src = src;
    }
    if (
      await image.decode().then(
        () => true,
        () => false,
      )
    )
      return true;
  }
  return false;
}
const all = async (images: HTMLImageElement[]) => (await Promise.all(images.map(load))).every(Boolean);

export function startHero(): Hero & { phone(): Promise<void> } {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const put = (e: HTMLElement, b: Box) =>
    Object.assign(e.style, { left: px(b[0]), top: px(b[1]), width: px(b[2]), height: px(b[3]) });
  const [stage, phone, screen] = [$("st"), $("pw"), $("scr")];
  put($("ph"), box.phone);
  screen.style.transform = quad(292, 640, pts.phone.scr);

  // pivot = the scissors' screw. left and right = the ends of the cut line.
  const [pivot, left, right] = pts.pad_us.piv;
  const unit = [(right[0] - left[0]) / 3, (right[1] - left[1]) / 3];
  const origin = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2 - 40];

  const blank = $("gp").cloneNode(true) as HTMLElement;
  blank.removeAttribute("id");
  for (const e of blank.querySelectorAll("img")) e.removeAttribute("src");
  for (const e of blank.querySelectorAll("[id]")) e.removeAttribute("id");
  const scenes = new Map<BondKey, Scene>();
  let cur: BondKey | null = null;
  let amount = 5;
  let shown = TOTAL;
  let isCut = false;
  let dragging = false;
  let held = false;
  let visible = true;
  let [r, tx, ty] = [0, 0, 0];

  const build = (k: BondKey): Scene => {
    const first = $("gp");
    const el = k === "us" && first ? first : (blank.cloneNode(true) as HTMLElement);
    const part = Object.fromEntries([...el.querySelectorAll<HTMLElement>("[data-p]")].map((e) => [e.dataset.p, e]));
    const c = BOND[k].scissors;
    const src: Record<string, string> = {
      pad: pad(k),
      strip: strip(k),
      scA: scissor("A", c),
      scB: scissor("B", c),
      sh: SHADE,
    };
    const b = box[`pad_${k}`];
    for (const [name, url] of Object.entries(src)) {
      const image = part[name] as HTMLImageElement;
      if (image.getAttribute("src") !== url) image.src = url;
    }
    put(part.pad, b);
    put(part.mask, b);
    put(part.strip, box[`strip_${k}`]);
    put(part.scA, box[`scA_${c}`]);
    put(part.scB, box[`scB_${c}`]);
    put(part.sh, [box.shade[0] - b[0], box.shade[1] - b[1], box.shade[2], box.shade[3]]);
    part.seal.style.transform = quad(400, 400, pts[`pad_${k}`].seal);
    part.lab.style.transform = quad(240, 128, pts[`strip_${k}`].lab);
    part.lab.style.color = BOND[k].lb;
    for (const i of ["scA", "scB", "sh"]) part[i].style.transformOrigin = "0 0";
    part.sg.style.transformOrigin = `${origin[0]}px ${origin[1]}px`;
    const pictures = Object.keys(src).map((i) => part[i] as HTMLImageElement);
    const made = { el, part, pictures, moves: [] };
    scenes.set(k, made);
    return made;
  };
  const scene = (k: BondKey) => scenes.get(k) ?? build(k);

  /** Hands the whole scene to the browser as ready-made movements, so a busy page cannot make it stutter. */
  const animate = (k: BondKey) => {
    const { part, moves } = scene(k);
    moves.forEach((m) => m.cancel());
    const c = BOND[k].scissors;
    const run = (e: HTMLElement, at: number[], draw: (t: number) => Keyframe) =>
      e.animate(
        at.map((t) => ({ offset: offset(t), ...draw(t) })),
        { duration: (END - BEGIN) * 1000, iterations: Infinity, delay: WAIT, fill: "both" },
      );
    // Turns one half of the scissors around the screw, then moves it along the cut line.
    const half = (b: Box, side: number, ox = 0, oy = 0) => {
      return (t: number): Keyframe => {
        const snip = t > 0.35 && t < 1.7 ? (t - 0.35) / 0.45 : 0;
        const close = snip ? 0.5 - 0.5 * Math.cos(snip * Math.PI * 2) : 0;
        const along = 0.1 - 1.1 * ease((t - 0.35) / 1.35);
        const enter = ease((t - BEGIN) / 0.6);
        const exit = ease((t - 1.95) / 0.65);
        const x = unit[0] * along + ox + 60 * (1 - enter) + 120 * exit;
        const y = unit[1] * along + oy - 1900 * (1 - enter) - 2100 * exit;
        return {
          transform: `translate(${x}px,${y}px) translate(${pivot[0] - b[0]}px,${pivot[1] - b[1]}px) rotate(${side * 11 * close}deg) translate(${b[0] - pivot[0]}px,${b[1] - pivot[1]}px)`,
          opacity: ox ? enter * (1 - exit) : 1,
        };
      };
    };
    const slice = (t: number): Keyframe => {
      const lift = ease((t - 1.65) / 0.6);
      const go = ease((t - 2.35) / 1.05);
      const x = tx * go - 30 * lift * (1 - go);
      const y = ty * go - 95 * lift * (1 - go) - Math.sin(go * Math.PI) * 150;
      return {
        transform: `translate(${x}px,${y}px) rotate(${-4 * lift * (1 - go) + 9 * go}deg) scale(${1 - go * 0.66})`,
        opacity: go > 0.86 ? (1 - go) / 0.14 : 1,
      };
    };
    const back = (t: number): Keyframe => {
      const b = ease((t - 6.3) / 0.6);
      return { transform: `translate(0px,${(1 - b) * -70}px) rotate(0deg) scale(1)`, opacity: b };
    };
    const cutting = times([BEGIN, 2.6]);
    const flight = times([1.65, 3.4]);
    flight[flight.length - 1] = 6.3;
    const keys = [...flight.map((t) => [t, slice] as const), ...times([6.3, 6.9]).slice(1).map((t) => [t, back] as const)];
    scenes.get(k)!.moves = [
      run(part.scA, cutting, half(box[`scA_${c}`], -1)),
      run(part.scB, cutting, half(box[`scB_${c}`], 1)),
      run(part.sh, cutting, half(box.shade, -1, -30, 46)),
      part.sg.animate(
        keys.map(([t, draw]) => ({ offset: offset(t), ...draw(t) })),
        { duration: (END - BEGIN) * 1000, iterations: Infinity, delay: WAIT, fill: "both" },
      ),
    ];
  };

  const moves = () => (cur ? scene(cur).moves : []);
  const now = () => {
    const at = Number(moves()[0]?.currentTime ?? 0) - WAIT;
    return at < 0 ? BEGIN : ((at / 1000) % (END - BEGIN)) + BEGIN;
  };
  const go = (t: number) => moves().forEach((m) => (m.currentTime = WAIT + (t - BEGIN) * 1000));

  let roll = 0;
  /** Counts the number on the seal to its new value. */
  const count = (jump = false) => {
    cancelAnimationFrame(roll);
    const e = cur && scene(cur).part.sv;
    if (!e) return;
    const [from, to, start] = [shown, isCut ? TOTAL - amount : TOTAL, performance.now()];
    const step = (at: number) => {
      const x = jump || reduce ? 1 : Math.min(1, Math.max(0, (at - start) / 450));
      shown = Math.round(from + (to - from) * (1 - (1 - x) ** 3));
      e.textContent = `$${shown}`;
      if (x < 1) roll = requestAnimationFrame(step);
    };
    if (from !== to || jump) step(start);
  };
  const label = () => {
    if (cur) scene(cur).part.lab.textContent = `$${amount}`;
    $("sa").textContent = `+$${amount}`;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The words follow the movement: it looks at the scene's own clock and wakes up at the next change. */
  const words = (jump = false) => {
    clearTimeout(timer);
    if (!cur) return;
    const t = now();
    const cut = t >= CUT[0] && t < CUT[1];
    screen.classList.toggle("ok", (t >= RECEIVED[0] && t < RECEIVED[1]) || reduce);
    scene(cur).el.classList.toggle("cut", cut);
    if (cut !== isCut || jump) {
      isCut = cut;
      count(jump);
    }
    if (moves()[0]?.playState !== "running") return;
    const next = [CUT[0], RECEIVED[0], RECEIVED[1], CUT[1], END].find((x) => x > t + 0.001) ?? END;
    const lead = Math.max(0, WAIT - Number(moves()[0].currentTime ?? 0));
    timer = setTimeout(words, lead + (next - t) * 1000 + 8);
  };
  const run = () => {
    const on = visible && !dragging && !held && !reduce;
    moves().forEach((m) => (on ? m.play() : m.pause()));
    words();
  };

  const size = () => {
    const scale = stage.offsetWidth / 2300;
    const q = phone.offsetWidth / box.phone[2];
    const x = (phone.offsetLeft + phone.offsetWidth / 2 - stage.offsetLeft) / scale - origin[0];
    const y = (phone.offsetTop + phone.offsetHeight * 0.46 - stage.offsetTop) / scale - origin[1];
    if (scale === r && x === tx && y === ty) return false;
    [r, tx, ty] = [scale, x, y];
    for (const { el } of scenes.values()) (el.firstElementChild as HTMLElement).style.transform = `scale(${r})`;
    $("pf").style.transform = `scale(${q}) translate(${-box.phone[0]}px,${-box.phone[1]}px)`;
    return true;
  };
  scene("us");
  size();
  addEventListener("resize", () => {
    if (!size() || !cur) return;
    const t = now();
    animate(cur);
    go(t);
    run();
  });
  new IntersectionObserver((e) => {
    visible = e[0].isIntersecting;
    run();
  }).observe($("hero"));

  // The picture leans a little towards the pointer. It only works while it still has some way to go.
  if (!reduce && matchMedia("(hover: hover)").matches) {
    let [mx, my, sx, sy, moving] = [0, 0, 0, 0, false];
    const lean = () => {
      sx += (mx - sx) * 0.08;
      sy += (my - sy) * 0.08;
      stage.style.transform = `translate(${sx * -14}px,${sy * -10}px)`;
      phone.style.transform = `translate(${sx * -30}px,${sy * -20}px)`;
      moving = visible && Math.abs(mx - sx) + Math.abs(my - sy) > 0.004;
      if (moving) requestAnimationFrame(lean);
    };
    addEventListener(
      "pointermove",
      (e) => {
        mx = e.clientX / innerWidth - 0.5;
        my = e.clientY / innerHeight - 0.5;
        if (!moving && visible) {
          moving = true;
          requestAnimationFrame(lean);
        }
      },
      { passive: true },
    );
  }

  const far = () => Math.max(innerWidth * 0.46, 340);
  const timing: KeyframeAnimationOptions = { duration: 1000, easing: "cubic-bezier(.62,.04,.18,1)" };

  return {
    prepare: (k) => all(scene(k).pictures),
    async phone() {
      if (await load($("ph") as HTMLImageElement)) phone.classList.add("ready");
    },
    show(k) {
      const before = cur && scene(cur).el;
      // Only the bond that is leaving now stays for its way out. Anything older is gone at once.
      for (const { el } of scenes.values()) {
        if (el === before) continue;
        el.getAnimations().forEach((a) => a.cancel());
        el.remove();
      }
      if (before) {
        moves().forEach((m) => m.pause());
        before.classList.add("out");
        if (reduce) before.remove();
        else
          before.animate(
            [
              { transform: "none", opacity: 1 },
              { opacity: 1, offset: 0.22 },
              { opacity: 0, offset: 0.62 },
              { transform: `translateX(${-far()}px) rotate(-6deg) scale(.86)`, opacity: 0 },
            ],
            { ...timing, fill: "forwards" },
          ).onfinish = () => before.remove();
      }
      cur = k;
      held = false;
      const { el, part } = scene(k);
      el.firstElementChild!.setAttribute("style", `transform:scale(${r})`);
      el.classList.remove("out", "cut");
      el.classList.add("ready");
      stage.append(el);
      if (!reduce)
        el.animate(
          [
            { transform: `translateX(${far()}px) rotate(6deg) scale(.86)`, opacity: 0 },
            { opacity: 1, offset: 0.45 },
            { transform: "none", opacity: 1 },
          ],
          timing,
        );
      isCut = false;
      shown = TOTAL;
      part.sv.textContent = `$${TOTAL}`;
      label();
      animate(k);
      if (reduce) go(4);
      if (dragging) go(2.25);
      run();
    },
    amount(a) {
      amount = a;
      label();
      if (isCut) count(dragging);
    },
    drag(on) {
      if (dragging === on) return;
      dragging = on;
      if (on) go(2.25);
      run();
      if (on) words(true);
    },
    seek(t) {
      held = true;
      go(t);
      run();
      words(true);
    },
  };
}
