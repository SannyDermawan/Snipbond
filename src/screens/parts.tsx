"use client";
import { type ReactNode, useEffect, useRef } from "react";
import type { Code } from "../lib/assets";
import { BOND_TEXT } from "./format";

const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  pay: "M21 3L10 14M21 3l-7 18-4-7-7-4z",
  savings: "M4 20h16M6 20V10M10.500 20V10M13.500 20V10M18 20V10M3 10l9-6 9 6z",
  activity: "M4 6h16M4 12h16M4 18h10",
  ok: "M5 12.500l4.500 4.500L19 7.500",
  contacts: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.500-6 8-6s8 2 8 6",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  x: "M6 6l12 12M18 6L6 18",
  r: "M9 5l7 7-7 7",
  plus: "M12 5v14M5 12h14",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ k }: { k: IconName }) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[k]} />
  </svg>
);
export function Flag({ code }: { code: Code }) {
  const { icon } = BOND_TEXT[code];
  return (
    <span className="tk" style={{ background: icon ? `url(/flags/${icon}.svg) center/cover` : "#008ea6" }}>
      {icon ? "" : "$Y"}
    </span>
  );
}
export const Rows = ({ rows, id }: { rows: [string, ReactNode][]; id?: string }) => (
  <dl className="d" id={id}>
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
export const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="lk" href={href} target="_blank" rel="noopener">
    {children}
  </a>
);

/** A native dialog. `lock` hides the close button and ignores Escape while money is moving. */
export function Dialog(p: { title: string; onClose: () => void; lock?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={p.title}
      onCancel={(e) => {
        e.preventDefault();
        if (!p.lock) p.onClose();
      }}
    >
      <div className="t">
        <h2>{p.title}</h2>
        {!p.lock && (
          <button className="x" aria-label="Close" onClick={p.onClose}>
            <Icon k="x" />
          </button>
        )}
      </div>
      {p.children}
    </dialog>
  );
}
