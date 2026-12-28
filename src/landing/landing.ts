import { BOND, BONDS, type BondKey, FEE_CENTS, type LandingNetwork, NOTE, stills } from "./data";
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
  const hero = startHero();
  bonds(hero);
  flow();

  const nav = () => $("nav").classList.toggle("on", scrollY > 40);
  addEventListener("scroll", nav, { passive: true });
  nav();
  void wordmark();
}

/** Bond pickers and the amount slider. */
function bonds(hero: ReturnType<typeof startHero>) {
  // current = what the page shows. wanted = the last bond someone pressed.
  let current: BondKey = "us";
  let wanted: BondKey = "us";
  let started = false;
  const picker = all("#pk button");

  /** Swaps a picture further down the page once the new one can be drawn. */
  const swap = async (i: HTMLImageElement, src: string) => {
    i.dataset.next = src;
    const { top, bottom } = i.getBoundingClientRect();
    if (bottom < 0 || top > innerHeight) {
      i.src = src;
      i.style.opacity = "1";
      return;
    }
    const next = new Image();
    next.src = src;
    i.style.opacity = "0";
    await Promise.all([next.decode().catch(() => {}), new Promise((r) => setTimeout(r, 230))]);
    if (i.dataset.next !== src) return;
    i.src = src;
    await i.decode().catch(() => {});
    if (i.dataset.next === src) i.style.opacity = "1";
  };

  /** Everything on the page that carries the bond's colours or pictures, in one step. */
  const apply = (k: BondKey) => {
    const o = BOND[k];
    const root = document.documentElement.style;
    const top = $("hero");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && scrollY < top.offsetHeight) {
      const was = document.createElement("div");
      was.className = "was";
      const look = getComputedStyle(document.documentElement);
      for (const name of ["--a", "--b", "--d"]) was.style.setProperty(name, look.getPropertyValue(name));
      top.prepend(was);
      was.animate({ opacity: [1, 0] }, { duration: 700, easing: "ease", fill: "forwards" }).onfinish = () => was.remove();
    }
    for (const name of ["a", "b", "d", "ac"] as const) root.setProperty(`--${name}`, o[name]);
    picker.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.k === k)));
    const pictures = [
      ["section:not(#bonds) img[data-i=us]", k],
      ["img[data-i=lock]", `lock_${k}`],
      ["img[data-i=cut]", `cut_${k}`],
    ];
    for (const [selector, picture] of pictures)
      all<HTMLImageElement>(selector).forEach((i) => void swap(i, stills[picture]));
    ($("tb") as HTMLImageElement).src = slip(k);
    current = k;
  };
  const open = (k: BondKey) => all("#acc button").forEach((x) => x.classList.toggle("on", x.dataset.k === k));
  const waiting = (k?: BondKey) => picker.forEach((x) => x.toggleAttribute("aria-busy", x.dataset.k === k));

  /** The page keeps the bond it shows until every picture of the new one is ready. Only the last press counts. */
  const pick = async (k: BondKey) => {
    wanted = k;
    open(k);
    if (k === current) return waiting();
    // Before the first bond is on the page there is no picture that could disagree with the colours.
    if (!started) return apply(k);
    waiting(k);
    const ready = await hero.prepare(k);
    if (wanted !== k) return;
    waiting();
    if (ready) {
      apply(k);
      hero.show(k);
    } else {
      wanted = current;
      open(current);
    }
  };
  all("#acc button,#pk button").forEach((b) => (b.onclick = () => void pick(b.dataset.k as BondKey)));

  /** Fetches the other bonds quietly, so a press is answered at once. */
  let fetched = false;
  const others = async () => {
    if (fetched) return;
    fetched = true;
    for (const [k] of BONDS) await hero.prepare(k);
  };
  const first = async () => {
    // The words on the bond and the phone belong to the pictures, so neither shows without the other.
    // Until then the page is the headline, the text and the buttons, which need nothing.
    await Promise.race([
      document.fonts.load("italic 900 100px Fraunces"),
      new Promise((r) => setTimeout(r, 3000)),
    ]).catch(() => {});
    void hero.phone();
    for (;;) {
      const k = wanted;
      const ready = await hero.prepare(k);
      if (k !== wanted) continue;
      started = true;
      if (ready) hero.show(k);
      break;
    }
    window.H = hero;
    const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    for (const e of ["pointerenter", "focusin", "touchstart"])
      $("pk").addEventListener(e, () => void others(), { once: true, passive: true });
    if (!saving && innerWidth > 860) setTimeout(() => void others(), 4000);
  };
  first().catch((e) => console.error("hero", e));

  const slider = $("rg") as HTMLInputElement;
  const slide = () => {
    const v = +slider.value;
    $("p").textContent = `$${v}`;
    $("k").textContent = `$${120 - v}`;
    slider.style.setProperty("--v", `${((v - 1) / 49) * 100}%`);
    hero.amount(v);
  };
  slider.oninput = () => {
    hero.drag(true);
    slide();
  };
  slider.onchange = () => hero.drag(false);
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
      swap("sec", stellar ? "under 10" : "about 30");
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
      swap("m1", stellar ? "1 approval" : "1 or 2 approvals");
      swap("m2", stellar ? "Under 10 seconds" : "About 30 seconds");
      swap("m3", stellar ? "Under 1¢" : `About ${FEE_CENTS[net]}¢`);
      start = performance.now();
    };
  });

  const cards = all("#g4 .cd");
  const nodes = all(".nd");
  const [bond, note] = all(".tk span");
  const [token, line, time] = [$("tk"), $("tf"), $("tt")];
  let width = 0;
  const measure = () => (width = $("trk").clientWidth);
  measure();
  addEventListener("resize", () => {
    measure();
    if (force != null) draw(0);
  });
  const draw = (now: number) => {
    const stellar = net === "Stellar";
    const length = stellar ? 5 : 10;
    const t = force ?? (now - start) / 1000;
    const x = Math.min(1, t / length);
    const at = (ease((x - 0.08) / 0.2) + ease((x - 0.36) / 0.2) + ease((x - 0.7) / 0.2)) / 3;
    const flip = ease((x - 0.46) / 0.12);
    token.style.transform = `translateX(${width * 0.75 * at}px) scale(${1 - 0.25 * ease((x - 0.93) / 0.07)})`;
    line.style.transform = `scaleX(${at})`;
    bond.style.transform = `perspective(500px) rotateX(${flip * 180}deg)`;
    note.style.transform = `perspective(500px) rotateX(${flip * 180 - 180}deg)`;
    const clock = `${Math.round(x * (stellar ? 5 : 30))}s`;
    if (time.textContent !== clock) time.textContent = clock;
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
    let going = false;
    const loop = (now: number) => {
      going = seen;
      if (!seen) return;
      draw(now);
      requestAnimationFrame(loop);
    };
    draw(0);
    new IntersectionObserver(
      (e) => {
        const now = e[0].isIntersecting;
        if (now && !seen) {
          start = performance.now();
          if (!going) requestAnimationFrame(loop);
          going = true;
        }
        seen = now;
      },
      { threshold: 0.35 },
    ).observe($("g4"));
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
