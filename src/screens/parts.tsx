"use client";
import { createContext, type ReactNode, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { Source } from "../lib/assets";
import { explorerTx } from "../lib/horizon";
import type { Holding } from "../lib/quotes";
import { REMOTE, type Remote } from "../lib/networks";
import { usdFromRate } from "../lib/money";
import { useApp, useData } from "./app-state";
import { BOND_TEXT, cents, codeText } from "./format";

const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  pay: "M21 3L10 14M21 3l-7 18-4-7-7-4z",
  savings: "M5 4h14v16H5zM5 9h14M9 13h6",
  activity: "M4 6h16M4 12h16M4 18h10",
  contacts: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  ok: "M5 12.500l4.500 4.500L19 7.500",
  wait: "M12 6v6l4 3M12 3a9 9 0 100 18 9 9 0 000-18z",
  find: "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.500 4.500",
  x: "M6 6l12 12M18 6L6 18",
  r: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  out: "M8 5h11v11M19 5L6 18",
  back: "M15 5l-7 7 7 7",
  add: "M12 5v14M5 12h14",
  del: "M9 5h12v14H9l-6-7zM12 9l6 6M18 9l-6 6",
  edit: "M4 20h4L19 9l-4-4L4 16z",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M20 18v2h-2M14 20h1",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9h1",
  wallet: "M4 7h16v12H4zM4 7l11-3v3M15.500 13h1",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ k }: { k: IconName }) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[k]} />
  </svg>
);
export function Flag({ code }: { code: Source }) {
  const { icon } = BOND_TEXT[code];
  return (
    <span className={"flag f-" + code} style={icon ? { backgroundImage: `url(/flags/${icon}.svg)` } : undefined}>
      {icon ? "" : code === "USDC" ? "$" : "$Y"}
    </span>
  );
}
const useMedia = (query: string) =>
  useSyncExternalStore(
    (tell) => {
      const m = matchMedia(query);
      m.addEventListener("change", tell);
      return () => m.removeEventListener("change", tell);
    },
    () => matchMedia(query).matches,
    () => false,
  );
/** Phones and tablets, where our own large keys replace the system keyboard. */
export const useTouch = () => useMedia("(hover: none) and (pointer: coarse)");
/** Room for two columns. The same width as in app.css. */
export const useWide = () => useMedia("(min-width: 1000px)");

export type RowList = [string, ReactNode][];
export const Rows = ({ rows, id }: { rows: RowList; id?: string }) => (
  <dl className="rows" id={id}>
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
export const Out = ({ href, children, className = "lk" }: { href: string; children: ReactNode; className?: string }) => (
  <a className={className} href={href} target="_blank" rel="noopener">
    {children}
    <Icon k="out" />
  </a>
);

/** Your savings as one bar, with the piece that this payment cuts off. */
export function Cut({ part, of, them, gets, keeps }: { part: number; of: number; them: string; gets: string; keeps: string }) {
  return (
    <div className="cut">
      <div className="bar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, Math.max(4, (part / of) * 100))}%` }} />
        {part < of && <i />}
      </div>
      <dl>
        <div>
          <dt>{them}</dt>
          <dd>{gets}</dd>
        </div>
        <div>
          <dt>You still have</dt>
          <dd>{keeps}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Straight to the public record: Stellar always, and the other network once the money has landed there. */
export function ChainLinks({ hash, remote, arrival }: { hash: string; remote?: Remote | null; arrival?: string }) {
  return (
    <div className="chain">
      <Out className="btn" href={explorerTx(hash)}>
        View on Stellar
      </Out>
      {remote &&
        (arrival ? (
          <Out className="btn" href={REMOTE[remote].tx(arrival)}>
            View on {remote}
          </Out>
        ) : (
          <span className="btn off" role="status">
            Arriving on {remote}…
          </span>
        ))}
    </div>
  );
}

/** A sentence about what is wrong, always with a way forward. */
export function Help({ text, action, act }: { text: ReactNode; action?: string; act?: () => void }) {
  return (
    <span className="help">
      <span>{text}</span>
      {action && (
        <button type="button" className="fix" onClick={act}>
          {action}
        </button>
      )}
    </span>
  );
}

/** Light is what everyone starts with. The choice stays in this browser. */
export function ThemeSwitch() {
  const { theme, setTheme } = useApp();
  return (
    <div className="seg" role="group" aria-label="Theme">
      {(["light", "dark"] as const).map((t) => (
        <button type="button" key={t} aria-pressed={t === theme} onClick={() => setTheme(t)}>
          {t === "light" ? "Light" : "Dark"}
        </button>
      ))}
    </div>
  );
}

/** Your bonds as cards that overlap, the last one fully open. Each leads to its own page in Savings. */
export function Stack({ holdings }: { holdings: Holding[] }) {
  const { market } = useData();
  const { setBond } = useApp();
  return (
    <div className="stack-cards">
      {holdings.map((h) => (
        <a key={h.code} href="#savings" className={"bond b-" + h.code} onClick={() => setBond(h.code)}>
          <Flag code={h.code} />
          <b>{BOND_TEXT[h.code].name}</b>
          <span>{cents(h.cents)}</span>
          <small>{codeText(market, h.code)}</small>
          <small>{h.rate && h.code !== "USDC" ? `$${usdFromRate(h.rate).toFixed(4)} each` : ""}</small>
        </a>
      ))}
    </div>
  );
}

const Close = createContext<() => void>(() => {});
/** Closes the dialog around you, after it has slid away. */
export const useClose = () => useContext(Close);

/** A native dialog, a sheet from the bottom on phones. `lock` keeps it open while money is moving. */
export function Dialog(p: {
  title: string;
  onClose: () => void;
  lock?: boolean;
  step?: string;
  /** Fills a phone's screen under a large sign, for how a payment ended. */
  whole?: "ok" | "wait";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const after = useRef(p.onClose);
  after.current = p.onClose;
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  const close = () => {
    const d = ref.current;
    if (!d || matchMedia("(prefers-reduced-motion: reduce)").matches) return after.current();
    d.classList.add("bye");
    setTimeout(() => after.current(), 150);
  };
  return (
    <dialog
      ref={ref}
      className={p.whole ? "whole" : undefined}
      aria-label={p.title}
      onCancel={(e) => {
        e.preventDefault();
        if (!p.lock) close();
      }}
      onClick={(e) => e.target === ref.current && !p.lock && close()}
    >
      <Close value={close}>
        <div className="sheet" key={p.step ?? "one"}>
          <div className="top">
            {!p.whole && <h2>{p.title}</h2>}
            {!p.lock && (
              <button type="button" className="x" aria-label="Close" onClick={close}>
                <Icon k="x" />
              </button>
            )}
          </div>
          {p.whole && (
            <>
              <span className={"sign " + p.whole}>
                <Icon k={p.whole} />
              </span>
              <h2>{p.title}</h2>
            </>
          )}
          {p.children}
        </div>
      </Close>
    </dialog>
  );
}
