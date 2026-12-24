import geometry from "../config/hero-geometry.json";
import { BOND, BONDS, type BondKey, pad, PHONE, scissor, SHADE, strip } from "./data";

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
  pick(k: BondKey): void;
  amount(dollars: number): void;
  drag(on: boolean): void;
  /** Jumps to a second of the 7 second scene. The screenshot tool uses it to freeze motion. */
  seek(seconds: number): void;
};

export async function startHero(): Promise<Hero> {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const place = (id: string, src: string, b: Box) => {
    const e = $(id) as HTMLImageElement;
    if (src) e.src = src;
    Object.assign(e.style, { left: px(b[0]), top: px(b[1]), width: px(b[2]), height: px(b[3]) });
    return e;
  };
  place("ph", PHONE, box.phone);
  const shade = place("sh", SHADE, box.shade);
  $("seal").style.transform = quad(400, 400, pts.pad_us.seal);
  $("lab").style.transform = quad(240, 128, pts.strip_us.lab);
  $("scr").style.transform = quad(292, 640, pts.phone.scr);

  // pivot = the scissors' screw. left and right = the ends of the cut line.
  const [pivot, left, right] = pts.pad_us.piv;
  const unit = [(right[0] - left[0]) / 3, (right[1] - left[1]) / 3];
  const origin = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2 - 40];
  for (const i of ["scA", "scB", "sh"]) $(i).style.transformOrigin = "0 0";
  $("sg").style.transformOrigin = `${origin[0]}px ${origin[1]}px`;

  let cur: BondKey = "us";
  let amount = 5;
  let shown = 120;
  let old: HTMLElement | null = null;
  let t0 = performance.now() + 1100;
  let dragging = false;
  let [mx, my, sx, sy] = [0, 0, 0, 0];
  let visible = true;
  let received: boolean | null = null;
  let isCut: boolean | null = null;

  const paint = () => {
    const c = BOND[cur].scissors;
    $("lab").style.color = BOND[cur].lb;
    place("pad", pad(cur), box[`pad_${cur}`]);
    place("strip", strip(cur), box[`strip_${cur}`]);
    place("scA", scissor("A", c), box[`scA_${c}`]);
    place("scB", scissor("B", c), box[`scB_${c}`]);
    const mask = $("mask");
    const b = box[`pad_${cur}`];
    mask.style.setProperty("--m", `url(${pad(cur)})`);
    Object.assign(mask.style, { left: px(b[0]), top: px(b[1]), width: px(b[2]), height: px(b[3]) });
    shade.style.left = px(box.shade[0] - b[0]);
    shade.style.top = px(box.shade[1] - b[1]);
  };
  /** True once the picture can be drawn. A lost connection gets two more tries. */
  const load = async (src: string) => {
    for (let i = 0; i < 3; i++) {
      const image = new Image();
      image.src = src;
      if (
        await image.decode().then(
          () => true,
          () => false,
        )
      )
        return true;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
    return false;
  };
  // The words on the bond and the phone belong to the pictures, so neither shows without the other.
  // Until then the page is the headline, the text and the buttons, which need nothing.
  const lettering = Promise.race([
    document.fonts.load("italic 900 100px Fraunces"),
    new Promise((r) => setTimeout(r, 3000)),
  ]).catch(() => {});
  const [bondReady, phoneReady] = await Promise.all([
    Promise.all([pad("us"), strip("us"), scissor("A", "r"), scissor("B", "r"), SHADE].map(load)),
    load(PHONE),
    lettering,
  ]);
  paint();

  let [tx, ty] = [0, 0];
  const stage = $("st");
  const phone = $("pw");
  const size = () => {
    const r = stage.offsetWidth / 2300;
    const q = phone.offsetWidth / box.phone[2];
    $("fr").style.transform = `scale(${r})`;
    $("pf").style.transform = `scale(${q}) translate(${-box.phone[0]}px,${-box.phone[1]}px)`;
    const a = stage.getBoundingClientRect();
    const b = phone.getBoundingClientRect();
    tx = (b.left + b.width / 2 - a.left) / r - origin[0];
    ty = (b.top + b.height * 0.46 - a.top) / r - origin[1];
  };
  size();
  $("gp").classList.toggle("ready", bondReady.every(Boolean));
  phone.classList.toggle("ready", phoneReady);
  t0 = performance.now() + 1100;
  addEventListener("resize", size);
  addEventListener("pointermove", (e) => {
    mx = e.clientX / innerWidth - 0.5;
    my = e.clientY / innerHeight - 0.5;
  });
  new IntersectionObserver((e) => (visible = e[0].isIntersecting)).observe($("hero"));

  // Turns one half of the scissors around the screw, then moves it along the cut line.
  const half = (e: HTMLElement, b: Box, deg: number, k: number, ox = 0, oy = 0) => {
    e.style.transform = `translate(${unit[0] * k + ox}px,${unit[1] * k + oy}px) translate(${pivot[0] - b[0]}px,${pivot[1] - b[1]}px) rotate(${deg}deg) translate(${b[0] - pivot[0]}px,${b[1] - pivot[1]}px)`;
  };
  const label = () => {
    $("lab").textContent = `$${amount}`;
    $("sa").textContent = `+$${amount}`;
  };

  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!visible) return;
    let t = (now - t0) / 1000;
    if (t > 7.2 && !dragging && !reduce) {
      t0 = now;
      t = 0;
    }
    if (dragging) t = 2.25;
    if (reduce) t = 4;
    sx += (mx - sx) * 0.05;
    sy += (my - sy) * 0.05;
    const float = reduce ? 0 : Math.sin(now / 1700);
    stage.style.transform = `translate(${sx * -14}px,${sy * -10 + float * 5}px)`;
    phone.style.transform = `translate(${sx * -30}px,${sy * -20 - float * 6}px)`;

    const snip = t > 0.35 && t < 1.7 ? (t - 0.35) / 0.45 : 0;
    const close = snip ? 0.5 - 0.5 * Math.cos(snip * Math.PI * 2) : 0;
    const along = 0.1 - 1.1 * ease((t - 0.35) / 1.35);
    const enter = reduce ? 1 : ease((t + 0.35) / 0.6);
    const exit = reduce ? 0 : ease((t - 1.95) / 0.65);
    const y0 = -1900 * (1 - enter) - 2100 * exit;
    const x0 = 60 * (1 - enter) + 120 * exit;
    const c = BOND[cur].scissors;
    half($("scA"), box[`scA_${c}`], -11 * close, along, x0, y0);
    half(shade, box.shade, -11 * close, along, -30 + x0, 46 + y0);
    half($("scB"), box[`scB_${c}`], 11 * close, along, x0, y0);
    shade.style.opacity = String(enter * (1 - exit));

    const want = isCut ? TOTAL - amount : TOTAL;
    if (shown !== want) {
      shown += (want - shown) * 0.14;
      if (Math.abs(shown - want) < 0.5) shown = want;
      $("sv").textContent = `$${Math.round(shown)}`;
    }

    const lift = ease((t - 1.65) / 0.6);
    const go = ease((t - 2.35) / 1.05);
    const back = ease((t - 6.3) / 0.6);
    const slice = $("sg");
    if (back > 0) {
      slice.style.opacity = String(back);
      slice.style.transform = `translate(0,${(1 - back) * -70}px)`;
    } else {
      const x = tx * go - 30 * lift * (1 - go);
      const y = ty * go - 95 * lift * (1 - go) - Math.sin(go * Math.PI) * 150;
      slice.style.opacity = String(go > 0.86 ? (1 - go) / 0.14 : 1);
      slice.style.transform = `translate(${x}px,${y}px) rotate(${-4 * lift * (1 - go) + 9 * go}deg) scale(${1 - go * 0.66})`;
    }
    const ok = (t > 3.25 && t < 6.4) || reduce;
    if (ok !== received) {
      received = ok;
      $("scr").classList.toggle("ok", ok);
    }
    const cut = t > 1.6 && t < 6.5;
    if (cut !== isCut) {
      isCut = cut;
      label();
    }
  }
  label();
  requestAnimationFrame(frame);

  const group = $("gp");
  const far = () => Math.max(innerWidth * 0.46, 340);
  const timing: KeyframeAnimationOptions = { duration: 1000, easing: "cubic-bezier(.62,.04,.18,1)", fill: "both" };
  const arrive = () => {
    if (reduce) return;
    group.animate(
      [
        { transform: `translateX(${far()}px) rotate(6deg) scale(.86)`, opacity: 0 },
        { opacity: 1, offset: 0.45 },
        { transform: "none", opacity: 1 },
      ],
      { ...timing, fill: "none" },
    );
  };
  arrive();
  setTimeout(() => {
    for (const [k] of BONDS) void Promise.all([load(pad(k)), load(strip(k))]);
    void Promise.all([load(scissor("A", "b")), load(scissor("B", "b"))]);
  }, 600);

  return {
    // The current bond leaves to the left while the chosen one arrives from the right.
    pick(k) {
      if (k === cur) return;
      old?.remove();
      old = null;
      if (!reduce) {
        const copy = group.cloneNode(true) as HTMLElement;
        copy.querySelectorAll("#scA,#scB,#mask").forEach((e) => e.remove());
        if (isCut) copy.querySelector("#sg")?.remove();
        copy.removeAttribute("id");
        copy.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
        stage.prepend(copy);
        old = copy;
        copy.animate(
          [
            { transform: "none", opacity: 1 },
            { opacity: 1, offset: 0.22 },
            { opacity: 0, offset: 0.62 },
            { transform: `translateX(${-far()}px) rotate(-6deg) scale(.86)`, opacity: 0 },
          ],
          timing,
        ).onfinish = () => {
          copy.remove();
          if (old === copy) old = null;
        };
      }
      cur = k;
      group.getAnimations().forEach((a) => a.cancel());
      paint();
      arrive();
      isCut = null;
      shown = TOTAL;
      $("sv").textContent = `$${TOTAL}`;
      t0 = performance.now() + 1000;
    },
    amount(a) {
      amount = a;
      label();
      if (dragging) {
        shown = TOTAL - amount;
        $("sv").textContent = `$${shown}`;
      }
    },
    drag(on) {
      dragging = on;
      if (!on) t0 = performance.now() - 2250;
    },
    seek(s) {
      t0 = performance.now() - s * 1000;
    },
  };
}
