"use client";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./parts";

/** What the text becomes after a key. The first key replaces what was there, as if it was selected. */
export function pressKey(value: string, key: string, fresh: boolean): string {
  if (key === "del") return fresh ? "" : value.slice(0, -1);
  const now = fresh ? "" : value;
  if (key === ".") return now.includes(".") ? now : (now || "0") + ".";
  if (/\.\d\d$/.test(now) || now.replace(/\..*/, "").length >= 7) return now;
  return now === "0" ? key : now + key;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];

/** Rises from the bottom of a phone. `inline` puts the keys on the page, where a tablet has the room. */
export function Keypad(p: { value: string; onChange: (v: string) => void; inline?: boolean; /** Stays where it is in the page, for a field inside a sheet. */ here?: boolean }) {
  const fresh = useRef(true);
  const press = (k: string) => {
    p.onChange(pressKey(p.value, k, fresh.current));
    fresh.current = false;
  };
  const keys = (
    // Keeps the focus, and so the caret, in the field above.
    <div className={p.inline ? "keypad inline" : "keypad"} role="group" aria-label="Number keys" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}>
      {KEYS.map((k) => (
        <button type="button" key={k} aria-label={k === "del" ? "Delete" : k === "." ? "Point" : k} onClick={() => press(k)}>
          {k === "del" ? <Icon k="del" /> : k}
        </button>
      ))}
      <button type="button" className="btn a" onClick={() => (document.activeElement as HTMLElement | null)?.blur()}>
        <Icon k="ok" />
        Done
      </button>
    </div>
  );
  return p.inline || p.here ? keys : createPortal(keys, document.body);
}
