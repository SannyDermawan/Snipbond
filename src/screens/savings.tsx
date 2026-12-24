"use client";
import { labelOf } from "@/lib/assets";
import { usdFromRate } from "@/lib/money";
import { useApp, useData } from "./app-state";
import { BOND_TEXT, cents, units } from "./format";
import { Flag } from "./parts";

export function Savings() {
  const { setModal, setPrefill, go } = useApp();
  const { holdings, market } = useData();
  const total = holdings.reduce((t, h) => t + h.cents, 0);
  return (
    <>
      <div className="hd">
        <div>
          <h1>Savings</h1>
          <p className="mu num">
            {cents(total)} across {holdings.filter((h) => h.units).length} assets
          </p>
          <p className="mu nte">Need bonds to try a payment? Choose Add to get free test bonds.</p>
        </div>
      </div>
      <div className="gs">
        {holdings.map((h) => {
          const { name, risk } = BOND_TEXT[h.code];
          const label = labelOf(market, h.code);
          return (
            <div className="c bond" key={h.code}>
              <div className="as">
                <Flag code={h.code} />
                <span>
                  <b>{name}</b>
                  <small>{h.code}</small>
                </span>
                {label !== "Official test token" && (
                  <span className="lab o" style={{ marginLeft: "auto" }}>
                    {label}
                  </span>
                )}
              </div>
              <div>
                <div className="v num">{cents(h.cents)}</div>
                <span className="mu num">
                  {units(h.units)} {h.code}{" "}
                  {h.rate ? "at $" + usdFromRate(h.rate).toFixed(4) : "has no buyer right now"}
                </span>
              </div>
              <p>{risk}</p>
              <div className="bb">
                <button
                  className="btn a"
                  disabled={!h.cents}
                  onClick={() => {
                    setPrefill({ to: "", network: "", name: "", from: [h.code] });
                    go("pay");
                  }}
                >
                  Pay from this
                </button>
                <button className="btn" onClick={() => setModal({ kind: "add", code: h.code })}>
                  Add
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
