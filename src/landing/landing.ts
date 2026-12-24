import { BOND, type BondKey, FEE_CENTS, type LandingNetwork, NOTE, stills } from "./data";
import { type Hero, startHero } from "./hero";

declare global {
  interface Window {
    H?: Hero;
    F?: (seconds: number) => void;
  }
}
const $ = (id: string) => document.getElementById(id) as HTMLElement;
const all = <T extends HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** A flat slice of the bond in the country's colours. */
function slip(k: BondKey) {
  const bars = BOND[k].stripes.map((c, i) => `<rect y="${i * 18}" width="124" height="18.5" fill="${c}"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 124 54" preserveAspectRatio="none">${bars}<path d="M0 2H124M0 52H124" stroke="#fff" stroke-width="1.5" stroke-dasharray="5 4" opacity=".8"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

let started = false;
export function startLanding() {
  if (started) return;
  started = true;
  let hero: Hero | undefined;
  bonds(() => hero);
  flow();

  const nav = () => $("nav").classList.toggle("on", scrollY > 40);
  addEventListener("scroll", nav, { passive: true });
  nav();

  const slider = $("rg") as HTMLInputElement;
  startHero()
    .then((h) => {
      hero = window.H = h;
      h.amount(+slider.value);
      // Someone may have chosen another bond while the pictures were still on their way.
      h.pick(document.querySelector<HTMLElement>("#pk [aria-pressed=true]")!.dataset.k as BondKey);
    })
    .catch((e) => console.error("hero", e));
  void wordmark();
}

/** Bond pickers and the amount slider. */
function bonds(hero: () => Hero | undefined) {
  const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
  const pick = (k: BondKey) => {
    const o = BOND[k];
    const root = document.documentElement.style;
    for (const [name, colour] of [
      ["--a", o.a],
      ["--b", o.b],
      ["--d", o.d],
      ["--ac", o.ac],
    ])
      root.setProperty(name, colour);
    all("#acc button").forEach((x) => x.classList.toggle("on", x.dataset.k === k));
    all("#pk button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.k === k)));
    const swaps = [
      ["section:not(#bonds) img[data-i=us]", k],
      ["img[data-i=lock]", `lock_${k}`],
      ["img[data-i=cut]", `cut_${k}`],
    ];
    for (const [selector, picture] of swaps)
      all<HTMLImageElement>(selector).forEach((i) => {
        i.style.opacity = "0";
        clearTimeout(timers.get(i));
        timers.set(
          i,
          setTimeout(() => {
            i.src = stills[picture];
            i.decode()
              .catch(() => {})
              .then(() => (i.style.opacity = "1"));
          }, 230),
        );
      });
    ($("tb") as HTMLImageElement).src = slip(k);
    hero()?.pick(k);
  };
  all("#acc button,#pk button").forEach((b) => (b.onclick = () => pick(b.dataset.k as BondKey)));

  const slider = $("rg") as HTMLInputElement;
  const slide = () => {
    const v = +slider.value;
    $("p").textContent = `$${v}`;
    $("k").textContent = `$${120 - v}`;
    slider.style.setProperty("--v", `${((v - 1) / 49) * 100}%`);
    hero()?.amount(v);
  };
  slider.oninput = () => {
    hero()?.drag(true);
    slide();
  };
  slider.onchange = () => hero()?.drag(false);
  slide();
}

/** One story for every network: the slice travels as a bond, turns into dollars, then reaches the phone. */
function flow() {
  let net: LandingNetwork = "Stellar";
  let start = 0;
  let seen = false;
  let force: number | null = null;
  ($("tn") as HTMLImageElement).src = NOTE;
  ($("tb") as HTMLImageElement).src = slip("us");
  const buttons = all("#chs button");
  buttons.forEach((b) => {
    b.onclick = () => {
      buttons.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      net = b.textContent as LandingNetwork;
      const stellar = net === "Stellar";
      const swap = (id: string, text: string) => {
        const e = $(id);
        if (e.textContent === text) return;
        e.animate?.([{ opacity: 0 }, { opacity: 1 }], 350);
        e.textContent = text;
      };
      swap("sec", stellar ? "5" : "30");
      swap("s3", stellar ? "It becomes dollars" : "Dollars go through Circle");
      swap(
        "p3",
        stellar
          ? "The slice turns into USDC, a digital dollar worth about $1."
          : `The slice turns into USDC, and Circle moves it to ${net}.`,
      );
      swap(
        "p4",
        stellar
          ? "Straight to her Stellar wallet. She does not need Snipbond or bonds."
          : `In her ${net} wallet. She does not need Snipbond, bonds or coins for fees.`,
      );
      swap("m1", stellar ? "1 approval" : "2 approvals");
      swap("m2", stellar ? "About 5 seconds" : "About 30 seconds");
      swap("m3", stellar ? "Under 1¢" : `About ${FEE_CENTS[net]}¢`);
      start = performance.now();
    };
  });

  const cards = all("#g4 .cd");
  const nodes = all(".nd");
  const [bond, note] = all(".tk span");
  const draw = (now: number) => {
    const stellar = net === "Stellar";
    const length = stellar ? 5 : 10;
    const t = force ?? (now - start) / 1000;
    const x = Math.min(1, t / length);
    const at = (ease((x - 0.08) / 0.2) + ease((x - 0.36) / 0.2) + ease((x - 0.7) / 0.2)) / 3;
    const flip = ease((x - 0.46) / 0.12);
    $("tk").style.left = `${12.5 + 75 * at}%`;
    $("tf").style.width = `${75 * at}%`;
    $("tk").style.transform = `scale(${1 - 0.25 * ease((x - 0.93) / 0.07)})`;
    bond.style.transform = `perspective(500px) rotateX(${flip * 180}deg)`;
    note.style.transform = `perspective(500px) rotateX(${flip * 180 - 180}deg)`;
    $("tt").textContent = `${Math.round(x * (stellar ? 5 : 30))}s`;
    const step = at > 0.985 ? 3 : at > 0.65 ? 2 : at > 0.32 ? 1 : 0;
    cards.forEach((c, i) => c.classList.toggle("on", i === step || x >= 1));
    nodes.forEach((c, i) => c.classList.toggle("on", i <= step));
    if (t > length + 2.6 && force == null) start = now;
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    force = 99;
    draw(0);
    buttons.forEach((b) => b.addEventListener("click", () => draw(0)));
  } else {
    new IntersectionObserver(
      (e) => {
        const now = e[0].isIntersecting;
        if (now && !seen) start = performance.now();
        seen = now;
      },
      { threshold: 0.35 },
    ).observe($("g4"));
    const loop = (now: number) => {
      if (seen) draw(now);
      requestAnimationFrame(loop);
    };
    loop(0);
  }
  window.F = (t) => {
    force = t;
    draw(0);
  };
}

/** Sizes the footer wordmark so its ink spans the column exactly. */
async function wordmark() {
  await document.fonts.ready;
  const e = $("wm");
  const x = document.createElement("canvas").getContext("2d")!;
  const fit = () => {
    let z = 200;
    let m!: TextMetrics;
    for (let i = 0; i < 4; i++) {
      x.font = `italic 900 ${z}px Fraunces`;
      x.letterSpacing = `${-0.02 * z}px`;
      m = x.measureText("Snipbond");
      z *= e.clientWidth / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
    }
    e.style.fontSize = `${z}px`;
    (e.firstElementChild as HTMLElement).style.marginLeft = `${m.actualBoundingBoxLeft}px`;
  };
  fit();
  addEventListener("resize", fit);
}
