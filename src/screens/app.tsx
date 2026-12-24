"use client";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Logo } from "@/components/logo";
import { short } from "@/lib/address";
import { explorerAccount } from "@/lib/horizon";
import { WALLET_NAME } from "@/wallet/session";
import { Activity } from "./activity";
import { AppContext, useApp, useAppState } from "./app-state";
import { AddDialog, EntryDialog } from "./dialogs";
import { Gate } from "./gate";
import { Home } from "./home";
import { Icon, type IconName, Out, ThemeSwitch } from "./parts";
import { Pay } from "./pay";
import { ContinueDialog } from "./pay-dialog";
import { BackupDialog, ContactDialog, Contacts, DeleteDialog, SettingsScreen } from "./people";
import { Savings } from "./savings";

const PAGES = {
  home: Home,
  savings: Savings,
  pay: Pay,
  activity: Activity,
  contacts: Contacts,
  settings: SettingsScreen,
};
type Page = keyof typeof PAGES;
const ORDER = Object.keys(PAGES) as Page[];
const title = (p: Page) => p[0].toUpperCase() + p.slice(1);

/** The page in the address bar. A change slides softly where the browser can do it without extra code. */
function usePage(): Page {
  const read = () => {
    const h = location.hash.slice(1);
    return h in PAGES ? (h as Page) : "home";
  };
  const [page, setPage] = useState<Page>("home");
  useEffect(() => {
    let now: Page = read();
    setPage(now);
    const on = () => {
      const next = read();
      if (next === now) return;
      const swap = () => {
        flushSync(() => setPage(next));
        scrollTo(0, 0);
      };
      document.documentElement.dataset.way = ORDER.indexOf(next) > ORDER.indexOf(now) ? "on" : "back";
      now = next;
      if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        document.startViewTransition(swap);
      else swap();
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return page;
}

function Modals() {
  const { modal } = useApp();
  switch (modal?.kind) {
    case "add":
      return <AddDialog first={modal.code} key={modal.code} />;
    case "entry":
      return <EntryDialog entry={modal.entry} />;
    case "contact":
      return <ContactDialog address={modal.address} network={modal.network} known={modal.name} />;
    case "continue":
      return <ContinueDialog pending={modal.pending} />;
    case "backup":
      return <BackupDialog />;
    case "delete":
      return <DeleteDialog />;
    default:
      return null;
  }
}

/** Says which network this is, in words people know. */
export function TestLabel() {
  return (
    <>
      <button className="pill" popoverTarget="about-test">
        Test money
      </button>
      <div popover="auto" id="about-test" className="pop">
        <button className="x" aria-label="Close" popoverTarget="about-test" popoverTargetAction="hide">
          <Icon k="x" />
        </button>
        <h2>No real money here</h2>
        <p>
          Snipbond runs on Stellar&apos;s test network, called testnet. Payments really happen there and anyone can look
          them up, but the money has no value.
        </p>
      </div>
    </>
  );
}

function AccountMenu() {
  const { session, setSession, setToast, go } = useApp();
  const { address, kind } = session!;
  const shut = () => document.getElementById("account")?.hidePopover();
  const copy = () => {
    shut();
    navigator.clipboard.writeText(address).then(
      () => setToast("Address copied"),
      () => setToast("Your browser blocked copying"),
    );
  };
  const leave = (word: string) => {
    shut();
    history.replaceState(null, "", "/app");
    setSession(null);
    setToast(word);
  };
  return (
    <>
      <button className="acct" popoverTarget="account" aria-label="Your account">
        <Icon k="wallet" />
        <span>{short(address)}</span>
        <Icon k="down" />
      </button>
      <div popover="auto" id="account" className="pop menu">
        <button className="x" aria-label="Close" onClick={shut}>
          <Icon k="x" />
        </button>
        <h2>{kind === "test" ? "Snipbond test account" : WALLET_NAME[kind]}</h2>
        <p className="addr">{address}</p>
        <div className="pair">
          <Out className="btn" href={explorerAccount(address)}>
            View on Stellar
          </Out>
          <button className="btn" onClick={copy}>
            Copy address
          </button>
        </div>
        <div className="set">
          <span>Theme</span>
          <ThemeSwitch />
        </div>
        <button
          onClick={() => {
            shut();
            go("settings");
          }}
        >
          <Icon k="settings" />
          Settings
        </button>
        <button onClick={() => leave("Choose a wallet")}>
          <Icon k="wallet" />
          Switch wallet
        </button>
        <button onClick={() => leave("Disconnected")}>
          <Icon k="x" />
          Disconnect
        </button>
        {kind === "test" && <p className="fine">This account stays saved in this browser, so you can come back to it.</p>}
      </div>
    </>
  );
}

function Shell() {
  const { data, offline, refresh, go } = useApp();
  const page = usePage();
  const Screen = PAGES[page];
  const link = (p: Page) => (
    <a key={p} href={"#" + p} aria-current={p === page ? "page" : undefined} className={"t-" + p}>
      <i>
        <Icon k={p as IconName} />
      </i>
      {title(p)}
    </a>
  );
  return (
    <div className="shell">
      <nav aria-label="Main">
        <Logo />
        {ORDER.map(link)}
      </nav>
      <header className={"on-" + page}>
        {page === "home" && <Logo />}
        {page === "settings" && (
          <button className="round back" aria-label="Back to Home" onClick={() => go("home")}>
            <Icon k="back" />
          </button>
        )}
        <h1>{title(page)}</h1>
        <ThemeSwitch />
        <TestLabel />
        <AccountMenu />
      </header>
      {offline && (
        <div className="notice" role="alert">
          <p>
            <b>We cannot reach the test network.</b>{" "}
            {data ? "These numbers may be out of date." : "Your savings are safe. Check your connection."}
          </p>
          <button className="btn s" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      )}
      <main className={"is-" + page}>
        {data ? (
          <Screen />
        ) : (
          <p className="wait" role="status">
            {offline ? "Waiting for the network" : "Opening your savings…"}
          </p>
        )}
      </main>
      {data && <Modals />}
    </div>
  );
}

function Message() {
  const { toast, setToast } = useApp();
  if (!toast) return null;
  return (
    <div className="toast" role="status" key={toast.text}>
      {toast.text}
      {toast.undo && (
        <button
          onClick={() => {
            toast.undo!();
            setToast("");
          }}
        >
          Undo
        </button>
      )}
    </div>
  );
}

export function App() {
  const state = useAppState();
  if (state.session === undefined)
    return (
      <div className="shell bare">
        <header>
          <Logo />
        </header>
      </div>
    );
  return (
    <AppContext value={state}>
      {state.session ? <Shell key={state.session.address} /> : <Gate />}
      <Message />
    </AppContext>
  );
}
