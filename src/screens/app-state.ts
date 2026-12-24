"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { type Code, type Market, PUBLIC_MARKET } from "../lib/assets";
import { type Candles, getCandles } from "../lib/candles";
import { type Entry, getHistory } from "../lib/history";
import { getQuotes, type Holding, holdingsOf, type Quotes } from "../lib/quotes";
import { type Balances, getBalances } from "../lib/stellar";
import { loadMarket, type Session } from "../wallet/session";
import { type Contact, type Pending, type Settings, store } from "../wallet/store";

export type Data = { market: Market; balances: Balances; quotes: Quotes; holdings: Holding[]; history: Entry[] };
/** What the Pay form starts with when another screen sends you there. */
export type Prefill = { to: string; network: string; name: string; from: Code[] };
export type Modal =
  | { kind: "add"; code: Code | "ALL" }
  | { kind: "entry"; entry: Entry }
  | { kind: "contact"; address?: string; network?: string }
  | { kind: "continue"; pending: Pending }
  | { kind: "disconnect" }
  | null;

export function useAppState() {
  const [session, setSessionState] = useState<Session | null | undefined>(undefined);
  const [data, setData] = useState<Data | null>(null);
  const [offline, setOffline] = useState(false);
  const [candles, setCandles] = useState<{ candles: Candles; copiedOn?: string } | null>(null);
  const [contacts, setContactsState] = useState<Contact[]>([]);
  const [settings, setSettingsState] = useState<Settings>({ keep: 0, slip: 0.5, from: "ALL" });
  const [pending, setPending] = useState<Pending[]>([]);
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToast] = useState("");
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const turn = useRef(0);

  const address = session?.address;
  /** Reads everything about the account from the network. The newest call wins. */
  const refresh = useCallback(async (): Promise<Data | null> => {
    if (!address) return null;
    const mine = ++turn.current;
    try {
      const { market } = await loadMarket(PUBLIC_MARKET);
      const [balances, quotes, history] = await Promise.all([
        getBalances(address),
        getQuotes(market),
        getHistory(address, market),
      ]);
      const next = { market, balances, quotes, history, holdings: holdingsOf(market, quotes, balances) };
      if (mine === turn.current) {
        setData(next);
        setOffline(false);
        setPending(store.pending(address));
      }
      return next;
    } catch {
      if (mine === turn.current) setOffline(true);
      return null;
    }
  }, [address]);

  useEffect(() => {
    setSessionState(store.session());
    setContactsState(store.contacts());
    setSettingsState(store.settings());
    void getCandles().then(setCandles);
  }, []);
  useEffect(() => {
    if (!address) return;
    void refresh();
    const timer = setInterval(() => document.visibilityState === "visible" && void refresh(), 30_000);
    const back = () => void refresh();
    addEventListener("online", back);
    return () => {
      clearInterval(timer);
      removeEventListener("online", back);
    };
  }, [address, refresh]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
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
    refresh,
    setModal,
    setToast,
    setPrefill,
    setSession(s: Session | null) {
      turn.current++;
      setData(null);
      store.setSession(s);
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
    reloadPending: () => address && setPending(store.pending(address)),
    go: (page: string) => (location.hash = page),
  };
}
export type AppState = ReturnType<typeof useAppState>;
export const AppContext = createContext<AppState | null>(null);
export const useApp = () => useContext(AppContext)!;
/** For screens that only show once the account has loaded. */
export const useData = () => useApp().data!;
