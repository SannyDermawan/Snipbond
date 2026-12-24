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
import { Icon, type IconName, Out } from "./parts";
import { Pay } from "./pay";
import { ContinueDialog } from "./pay-dialog";
import { BackupDialog, ContactDialog, Contacts, DeleteDialog, SettingsScreen } from "./people";
import { Savings } from "./savings";

const PAGES = {
  home: Home,
  pay: Pay,
  savings: Savings,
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
      return <ContactDialog address={modal.address} network={modal.network} />;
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
      <button className="test" popoverTarget="about-test">
        Test money
      </button>
      <div popover="auto" id="about-test" className="pop">
        <b>No real money here</b>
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
        <b>{WALLET_NAME[kind]}</b>
        <p className="addr">{address}</p>
        <button onClick={copy}>Copy address</button>
        <Out className="" href={explorerAccount(address)}>
          View on Stellar
        </Out>
        <button
          onClick={() => {
            shut();
            go("settings");
          }}
        >
          Settings
        </button>
        <hr />
        <button onClick={() => leave("Choose a wallet")}>Switch wallet</button>
        <button onClick={() => leave("Disconnected")}>Disconnect</button>
        {kind === "test" && <p className="fine">This account stays saved in this browser, so you can come back to it.</p>}
      </div>
    </>
  );
}

function Shell() {
  const { data, offline, refresh } = useApp();
  const page = usePage();
  const Screen = PAGES[page];
  const link = (p: Page) => (
    <a key={p} href={"#" + p} aria-current={p === page ? "page" : undefined} className={"t-" + p}>
      <Icon k={p as IconName} />
      {title(p)}
    </a>
  );
  return (
    <div className="shell">
      <header>
        <div className="w">
          <Logo />
          <nav aria-label="Main">{ORDER.map(link)}</nav>
          <TestLabel />
          <AccountMenu />
        </div>
      </header>
      {offline && (
        <div className="notice" role="alert">
          <p>
            <b>We cannot reach the test network.</b>{" "}
            {data ? "These numbers may be out of date." : "Your savings are safe. Check your connection."}
          </p>
          <button className="btn" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      )}
      <main>
        {data ? (
          <Screen />
        ) : (
          <div className="band wait">
            <div className="w">
              <h1 role="status">{offline ? "Waiting for the network" : "Opening your savings…"}</h1>
            </div>
          </div>
        )}
      </main>
      <footer className="w">Test tokens. They have no value and earn no real interest.</footer>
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
      <div className="shell">
        <header>
          <div className="w">
            <Logo />
          </div>
        </header>
        <div className="band wait" />
      </div>
    );
  return (
    <AppContext value={state}>
      {state.session ? <Shell key={state.session.address} /> : <Gate />}
      <Message />
    </AppContext>
  );
}
