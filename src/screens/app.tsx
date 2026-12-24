"use client";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/logo";
import { short } from "@/lib/address";
import { Activity } from "./activity";
import { AppContext, useApp, useAppState } from "./app-state";
import { AddDialog, EntryDialog } from "./dialogs";
import { Gate } from "./gate";
import { Home } from "./home";
import { Icon, type IconName } from "./parts";
import { Pay } from "./pay";
import { ContinueDialog } from "./pay-dialog";
import { ContactDialog, Contacts, DisconnectDialog, SettingsScreen } from "./people";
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

function usePage(): Page {
  const read = () => {
    const h = location.hash.slice(1);
    return h in PAGES ? (h as Page) : "home";
  };
  const [page, setPage] = useState<Page>("home");
  useEffect(() => {
    const on = () => {
      setPage(read());
      scrollTo(0, 0);
    };
    on();
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return page;
}

function Modals() {
  const { modal } = useApp();
  switch (modal?.kind) {
    case "add":
      return <AddDialog code={modal.code} key={modal.code} />;
    case "entry":
      return <EntryDialog entry={modal.entry} />;
    case "contact":
      return <ContactDialog address={modal.address} network={modal.network} />;
    case "continue":
      return <ContinueDialog pending={modal.pending} />;
    case "disconnect":
      return <DisconnectDialog />;
    default:
      return null;
  }
}

function Shell() {
  const { session, data, offline, refresh, setModal, setToast, toast } = useApp();
  const page = usePage();
  const Screen = PAGES[page];
  // A wallet that holds no test bonds is offered some straight away, once per visit.
  const offered = useRef(false);
  useEffect(() => {
    if (!data || offered.current) return;
    offered.current = true;
    if (data.holdings.every((h) => !h.units)) setModal({ kind: "add", code: "ALL" });
  }, [data, setModal]);
  const address = session!.address;
  return (
    <div className="sh">
      <aside aria-label="Main">
        <Logo />
        {(Object.keys(PAGES) as Page[]).map((p) => (
          <a
            key={p}
            className={p === page ? "n on" : "n"}
            href={"#" + p}
            aria-current={p === page ? "page" : undefined}
          >
            <Icon k={p as IconName} />
            {p[0].toUpperCase() + p.slice(1)}
          </a>
        ))}
        <div className="ft">Test tokens. They have no value and earn no real interest.</div>
      </aside>
      <div>
        <div className="tb">
          <div className="mo">
            <Logo style={{ margin: 0, padding: 0 }} />
          </div>
          <div className="hm" />
          <div>
            <span className="nt">Testnet</span>
            <button
              className="btn mono"
              id="ad"
              aria-label="Copy your address"
              onClick={() =>
                navigator.clipboard.writeText(address).then(
                  () => setToast("Address copied"),
                  () => setToast("Your browser blocked copying"),
                )
              }
            >
              {short(address)}
              <Icon k="copy" />
            </button>
          </div>
        </div>
        <main>
          {offline && (
            <div className="c pd wait" role="alert">
              <div>
                <b>We cannot reach the test network</b>
                <p className="mu">
                  {data
                    ? "These numbers may be out of date."
                    : "Your bonds are safe. Check your connection and try again."}
                </p>
              </div>
              <button className="btn" onClick={() => void refresh()}>
                Try again
              </button>
            </div>
          )}
          {data ? (
            <Screen />
          ) : (
            !offline && (
              <div className="empty" role="status">
                Loading your savings…
              </div>
            )
          )}
        </main>
      </div>
      {data && <Modals />}
      {toast && (
        <div className="tst" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export function App() {
  const state = useAppState();
  if (state.session === undefined) return null;
  return <AppContext value={state}>{state.session ? <Shell key={state.session.address} /> : <Gate />}</AppContext>;
}
