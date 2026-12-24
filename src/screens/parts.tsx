"use client";
import { createContext, type ReactNode, useContext, useEffect, useRef } from "react";
import type { Source } from "../lib/assets";
import { explorerTx } from "../lib/horizon";
import type { Holding } from "../lib/quotes";
import { REMOTE, type Remote } from "../lib/networks";
import { BOND_TEXT } from "./format";

const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  pay: "M21 3L10 14M21 3l-7 18-4-7-7-4z",
  savings: "M5 4h14v16H5zM5 9h14M9 13h6",
  activity: "M4 6h16M4 12h16M4 18h10",
  contacts: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  ok: "M5 12.500l4.500 4.500L19 7.500",
  x: "M6 6l12 12M18 6L6 18",
  r: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  out: "M8 5h11v11M19 5L6 18",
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

/**
 * Your savings as one strip of paper, a colour for each bond. What you pay is cut off the end.
 * `cut` is the part of the strip that leaves, from 0 to 1.
 */
export function Strip({ holdings, cut = 0 }: { holdings: Holding[]; cut?: number }) {
  const held = holdings.filter((h) => h.cents);
  const total = held.reduce((t, h) => t + h.cents, 0);
  // A tiny payment still has to be visible, and a tiny bond still has to be there.
  const part = cut <= 0 ? 0 : Math.min(1, Math.max(0.05, cut));
  const paper = held.map((h) => <i key={h.code} className={"f-" + h.code} style={{ flexGrow: h.cents / total + 0.02 }} />);
  const line = `${((1 - part) * 100).toFixed(2)}%`;
  return (
    <div className="strip" aria-hidden="true" data-cut={part > 0 || undefined}>
      <div style={{ clipPath: `inset(0 calc(100% - ${line}) 0 0)` }}>{paper}</div>
      <div style={{ clipPath: `inset(0 0 0 ${line})` }}>{paper}</div>
    </div>
  );
}

const Close = createContext<() => void>(() => {});
/** Closes the dialog around you, after it has slid away. */
export const useClose = () => useContext(Close);

/** A native dialog, a sheet from the bottom on phones. `lock` keeps it open while money is moving. */
export function Dialog(p: { title: string; onClose: () => void; lock?: boolean; step?: string; children: ReactNode }) {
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
            <h2>{p.title}</h2>
            {!p.lock && (
              <button className="x" aria-label="Close" onClick={close}>
                <Icon k="x" />
              </button>
            )}
          </div>
          {p.children}
        </div>
      </Close>
    </dialog>
  );
}
