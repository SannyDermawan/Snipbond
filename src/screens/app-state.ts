"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { type Code, type Market, PUBLIC_MARKET, type Source } from "../lib/assets";
import { type Candles, getCandles } from "../lib/candles";
import { type Entry, getHistory } from "../lib/history";
import { type Held, heldFor } from "../lib/held";
import { type Balances, getBalances } from "../lib/horizon";
import { getQuotes, type Holding, holdingsOf, type Quotes } from "../lib/quotes";
import { loadMarket, type Session } from "../wallet/session";
import { stopped, tidy } from "../wallet/transfer";
import type { Contact } from "../lib/contacts";
import { type Pending, type Settings, store, type Theme } from "../wallet/store";

export type Data = {
  market: Market;
  balances: Balances;
  quotes: Quotes;
  holdings: Holding[];
  history: Entry[];
  /** USDC other people sent that this wallet still has to collect. */
  waiting: Held[];
};
/** What the Pay form starts with when another screen sends you there. */
export type Prefill = { to: string; network: string; from: Source[] };
export type Toast = { text: string; undo?: () => void };
export type Modal =
  | { kind: "add"; code: Code | "ALL" }
  | { kind: "entry"; entry: Entry }
  | { kind: "contact"; address?: string; network?: string; name?: string }
  | { kind: "continue"; pending: Pending }
  | { kind: "backup" }
  | { kind: "delete" }
  | null;

const paintTheme = (t: Theme) => {
  document.documentElement.dataset.theme = t;
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", t === "dark" ? "#0a1022" : "#e9eef8");
};

export function useAppState() {
  const [session, setSessionState] = useState<Session | null | undefined>(undefined);
  const [data, setData] = useState<Data | null>(null);
  const [offline, setOffline] = useState(false);
  const [candles, setCandles] = useState<{ candles: Candles; copiedOn?: string } | null>(null);
  const [contacts, setContactsState] = useState<Contact[]>([]);
  const [settings, setSettingsState] = useState<Settings>({ keep: 0, slip: 0.5, from: "ALL" });
  const [pending, setPending] = useState<Pending[]>([]);
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToastState] = useState<Toast | null>(null);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [theme, setThemeState] = useState<Theme>("light");
  /** The bond that Savings shows. */
  const [bond, setBond] = useState<Source | "ALL">("ALL");
  const turn = useRef(0);
  const asked = useRef(false);
  const read = useRef(0);
  const busy = useRef(0);

  const address = session?.address;
  /** Reads everything about the account from the network. The newest call wins. */
  const refresh = useCallback(async (): Promise<Data | null> => {
    if (!address) return null;
    const mine = ++turn.current;
    busy.current++;
    try {
      const { market } = await loadMarket(PUBLIC_MARKET);
      const [balances, quotes, history, waiting] = await Promise.all([
        getBalances(address),
        getQuotes(market),
        getHistory(address, market),
        heldFor(address),
      ]);
      const next = { market, balances, quotes, history, waiting, holdings: holdingsOf(market, quotes, balances) };
      if (mine === turn.current) {
        read.current = Date.now();
        setData(next);
        setOffline(false);
        await tidy(address);
        const left = await stopped(address);
        if (mine === turn.current) setPending(left);
      }
      return next;
    } catch {
      // A phone cuts the requests of a page in the background. That says nothing about the network.
      if (mine === turn.current && document.visibilityState === "visible") setOffline(true);
      return null;
    } finally {
      busy.current--;
    }
  }, [address]);

  useEffect(() => {
    const saved = store.session();
    if (saved?.kind === "test") store.saveAccount(saved);
    setSessionState(saved);
    setContactsState(store.contacts());
    setSettingsState(store.settings());
    setThemeState(store.theme());
    paintTheme(store.theme());
  }, []);
  useEffect(() => {
    if (!address) return;
    void refresh();
    // Not while a slow connection is still answering the last one, or it would never finish.
    const timer = setInterval(
      () => document.visibilityState === "visible" && !busy.current && void refresh(),
      30_000,
    );
    const back = () => void refresh();
    const seen = () => document.visibilityState === "visible" && Date.now() - read.current > 5000 && void refresh();
    addEventListener("online", back);
    document.addEventListener("visibilitychange", seen);
    return () => {
      clearInterval(timer);
      removeEventListener("online", back);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [address, refresh]);
  // While the network is away, keep trying so nobody has to press.
  useEffect(() => {
    if (!offline) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const again = async () => {
      if (document.visibilityState === "visible") await refresh();
      if (live) timer = setTimeout(again, 4000);
    };
    timer = setTimeout(again, 3000);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [offline, refresh]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToastState(null), toast.undo ? 6000 : Math.max(2400, toast.text.length * 70));
    return () => clearTimeout(t);
  }, [toast]);

  return {
    session,
    data,
    offline,
    candles,
    contacts,
    settings,
    pending,
    modal,
    toast,
    prefill,
    theme,
    bond,
    refresh,
    setBond,
    setModal,
    setPrefill,
    setToast: (text: string, undo?: () => void) => setToastState(text ? { text, undo } : null),
    setTheme(t: Theme) {
      store.setTheme(t);
      setThemeState(t);
      paintTheme(t);
    },
    /** Asked for once, when a screen first needs prices. */
    loadCandles() {
      if (asked.current) return;
      asked.current = true;
      void getCandles().then(setCandles, () => (asked.current = false));
    },
    setSession(s: Session | null) {
      turn.current++;
      setData(null);
      setModal(null);
      setPrefill(null);
      store.setSession(s);
      if (s?.kind === "test") store.saveAccount(s);
      setSessionState(s);
    },
    setContacts(c: Contact[]) {
      store.setContacts(c);
      setContactsState(c);
    },
    setSettings(s: Settings) {
      store.setSettings(s);
      setSettingsState(s);
    },
    reloadPending: () => address && void stopped(address).then(setPending),
    go: (page: string) => (location.hash = page),
  };
}
export type AppState = ReturnType<typeof useAppState>;
export const AppContext = createContext<AppState | null>(null);
export const useApp = () => useContext(AppContext)!;
/** For screens that only show once the account has loaded. */
export const useData = () => useApp().data!;
/** Everything the account can pay with, in cents. */
export const totalOf = (holdings: Holding[]) => holdings.reduce((t, h) => t + h.cents, 0);
