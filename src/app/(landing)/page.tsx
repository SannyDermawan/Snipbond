import type { CSSProperties } from "react";
import proof from "@/config/proof.json";
import { Logo } from "@/components/logo";
import { preload } from "react-dom";
import { BONDS, NETWORKS, pad, PHONE, scissor, SHADE, stills, strip } from "@/landing/data";
import { LandingMotion } from "@/landing/motion";

export default function Landing() {
  // What the first view needs, asked for before any script runs.
  for (const font of ["fraunces", "geist"])
    preload(`/fonts/${font}.woff2`, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <>
      <nav id="nav">
        <div className="w">
          <Logo />
          <div className="lk">
            <a href="#how">How it works</a>
            <a href="#bonds">Bonds</a>
            <a href="#control">Safety</a>
            <a href="#proof">Proof</a>
            <a href="#faq">FAQ</a>
          </div>
          <a className="bt s" href="/app">
            Open app
          </a>
        </div>
      </nav>
      <main>
        <div id="hero">
          <div className="hs w">
            <h1>
              <span className="t1">
                Pay from
                <br />
                your <br className="ds" />
                savings.
              </span>{" "}
              <span className="t2">
                The rest
                <br />
                keeps earning.
              </span>
            </h1>
            <div
              id="st"
              role="img"
              aria-label="Red scissors cut a five dollar slice from a pad of bond savings. The slice flies to Maya's phone, which shows five dollars received."
            >
              <div className="gp" id="gp">
                <div id="fr" className="cv">
                  <img data-p="scB" src={scissor("B", "r")} alt="" />
                  <img data-p="pad" src={pad("us")} fetchPriority="high" alt="" />
                  <div data-p="mask">
                    <img data-p="sh" src={SHADE} alt="" />
                  </div>
                  <div data-p="seal" className="seal">
                    <b data-p="sv" className="sv">
                      $120
                    </b>
                    <span>earning</span>
                  </div>
                  <div data-p="sg" className="sg">
                    <img data-p="strip" src={strip("us")} alt="" />
                    <div data-p="lab" className="lab">
                      $5
                    </div>
                  </div>
                  <img data-p="scA" src={scissor("A", "r")} alt="" />
                </div>
              </div>
            </div>
            <div id="pw" aria-hidden="true">
              <div id="pf" className="cv">
                <img id="ph" src={PHONE} alt="" />
                <div id="scr">
                  <i className="is"></i>
                  <div className="av">M</div>
                  <div className="nm">Maya</div>
                  <div className="wt">
                    Waiting for
                    <br />
                    payment
                  </div>
                  <div className="rc">Received</div>
                  <div id="sa">+$5</div>
                  <svg
                    className="ck"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M7.5 12.4l3 3 6-6.3" />
                  </svg>
                </div>
              </div>
            </div>
            <div className="pk" id="pk" role="group" aria-label="Choose a bond">
              {BONDS.map(([k, b]) => (
                <button key={k} data-k={k} aria-pressed={k === "us"}>
                  <img src={`/img/t_${k}.avif`} alt="" width="190" height="225" />
                  {b.short}
                </button>
              ))}
            </div>
            <div className="hp">
              <p>
                Keep your dollars in government bonds. When you pay, Snipbond sells only that amount and sends dollars
                to the other person.
              </p>
              <div className="ct">
                <a className="bt" href="/app">
                  Open app
                </a>
                <a className="bt k" href="#how">
                  How it works
                </a>
              </div>
            </div>
            <div className="amt">
              <div className="r">
                <span>
                  You pay<b id="p">$5</b>
                </span>
                <span>
                  Keeps earning<b id="k">$115</b>
                </span>
              </div>
              <input id="rg" type="range" min="1" max="50" defaultValue="5" aria-label="Amount to pay in dollars" />
            </div>
          </div>
        </div>
        <div className="fx">
          <div className="w">
            <div>
              <b>5 assets</b>
              <span>4 government bonds, 1 dollar token</span>
            </div>
            <div>
              <b>7 networks</b>
              <span>Stellar and 6 others</span>
            </div>
            <div>
              <b>Under 1 cent</b>
              <span>network fee on Stellar</span>
            </div>
            <div>
              <b>No loan</b>
              <span>no debt and nothing to repay</span>
            </div>
          </div>
        </div>
        <section id="how">
          <div className="w">
            <div className="hd" style={{ "--c": "1fr 1fr" } as CSSProperties}>
              <h2>
                Your bonds become their dollars in <span id="sec">under 10</span> seconds
              </h2>
              <div>
                <p id="tl">Pick where the other person is.</p>
                <div className="chs" id="chs" role="group" aria-labelledby="tl">
                  {NETWORKS.map((n) => (
                    <button key={n} aria-pressed={n === "Stellar"}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="trk" id="trk" aria-hidden="true">
              <i className="bar"></i>
              <i className="bar f" id="tf"></i>
              <i className="nd"></i>
              <i className="nd"></i>
              <i className="nd"></i>
              <i className="nd"></i>
              <div className="tk" id="tk">
                <b id="tt">0s</b>
                <span className="tb">
                  <img id="tb" alt="" />
                  <em>$5 bond</em>
                </span>
                <span className="tn">
                  <img id="tn" alt="" />
                  <em>$5 USDC</em>
                </span>
              </div>
            </div>
            <ol className="g4" id="g4">
              <li className="cd">
                <div className="im">
                  <img loading="lazy" width="576" height="682" data-i="us" src={stills["us"]} alt="A full pad of bond savings" />
                </div>
                <div className="tx">
                  <h3>You approve $5</h3>
                  <p>Your bonds stay in your own wallet and earn until this moment.</p>
                </div>
              </li>
              <li className="cd">
                <div className="im">
                  <img loading="lazy" width="576" height="682" data-i="cut" src={stills["cut"]} alt="A slice cut from the bond pad" />
                </div>
                <div className="tx">
                  <h3>$5 of bonds is sold</h3>
                  <p>Only that slice, on Stellar, at the current market price.</p>
                </div>
              </li>
              <li className="cd">
                <div className="im">
                  <img loading="lazy" width="576" height="682" data-i="cash" src={stills["cash"]} alt="A stack of dollars" />
                </div>
                <div className="tx">
                  <h3 id="s3">It becomes dollars</h3>
                  <p id="p3">The slice turns into USDC, a digital dollar worth about $1.</p>
                </div>
              </li>
              <li className="cd">
                <div className="im">
                  <img loading="lazy" width="576" height="682" data-i="phone" src={stills["phone"]} alt="A phone showing five dollars received" />
                </div>
                <div className="tx">
                  <h3>Maya gets $5</h3>
                  <p id="p4">Straight to her Stellar wallet. She does not need Snipbond or bonds.</p>
                </div>
              </li>
            </ol>
            <div className="pn sm">
              <div>
                <b id="m1">1 approval</b>
                <span>in your wallet</span>
              </div>
              <div>
                <b id="m2">Under 10 seconds</b>
                <span>after you approve</span>
              </div>
              <div>
                <b id="m3">Under 1¢</b>
                <span>network fee</span>
              </div>
              <div>
                <b>$115 left</b>
                <span>still earning in bonds</span>
              </div>
            </div>
          </div>
        </section>
        <section id="why">
          <div className="w">
            <div className="hd">
              <h2>Stop choosing between earning and spending</h2>
              <p>
                Digital dollars in your own wallet are easy to spend but earn nothing by default. Bonds earn, but almost no one
                accepts them as payment.
              </p>
            </div>
            <table className="cmp pn">
              <thead>
                <tr>
                  <th>
                    <span style={{ position: "absolute", clipPath: "inset(50%)" }}>Feature</span>
                  </th>
                  <th>
                    <img loading="lazy" width="576" height="682" data-i="cash" src={stills["cash"]} alt="" />
                    Digital dollars
                  </th>
                  <th>
                    <img loading="lazy" width="576" height="682" data-i="lock" src={stills["lock"]} alt="" />
                    Bonds only
                  </th>
                  <th className="us">
                    <img loading="lazy" width="576" height="682" data-i="us" src={stills["us"]} alt="" />
                    Snipbond
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Earns while you hold it</td>
                  <td>No</td>
                  <td>Yes</td>
                  <td className="us">Yes</td>
                </tr>
                <tr>
                  <td>Pays people directly</td>
                  <td>Yes</td>
                  <td>No</td>
                  <td className="us">Yes</td>
                </tr>
                <tr>
                  <td>What they receive</td>
                  <td>Dollars</td>
                  <td>Bonds</td>
                  <td className="us">Dollars</td>
                </tr>
                <tr>
                  <td>Value can go down</td>
                  <td>Rarely</td>
                  <td>Yes</td>
                  <td className="us">Yes</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section id="bonds">
          <div className="w">
            <div className="hd">
              <h2>Choose what you save in</h2>
              <p>Pick one or mix several. Each asset has its own risk, so read the short note before you choose.</p>
            </div>
            <div className="acc" id="acc">
              {BONDS.map(([k, b]) => (
                <button
                  key={k}
                  data-k={k}
                  className={k === "us" ? "on" : ""}
                  style={{ "--ca": b.a, "--cb": b.b, "--cd": b.d } as CSSProperties}
                >
                  <img loading="lazy" width="576" height="682" data-i={k} src={stills[k]} alt="" />
                  <span className="tag">{b.status}</span>
                  <h3>{k === "usdy" ? "Dollar token" : b.name}</h3>
                  <span className="m">
                    {b.risk}
                    <br />
                    Token: {b.code}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
        <section id="control">
          <div className="w">
            <div className="hd">
              <h2>Ready to pay, with nothing to set up</h2>
              <p>Connect your wallet and pay right away. The protection you need is already on.</p>
            </div>
            <div className="ct4">
              <div>
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path d="M27 5L10 27h13l-3 16 18-23H25z" />
                </svg>
                <em>Automatic</em>
                <h3>Pay at the market price</h3>
                <p>
                  Your bonds are sold at the price available at that moment. You see the exact amount before you
                  approve.
                </p>
              </div>
              <div>
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path d="M6 10h36M6 38h36M8 28l9-7 8 6 15-11" />
                </svg>
                <em>Automatic</em>
                <h3>Protected from price jumps</h3>
                <p>If the price moves more than 0.5% before the sale, the payment stops and you keep your bonds.</p>
              </div>
              <div>
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path d="M20 28l8-8M17 21l-6 6a7 7 0 0010 10l6-6M31 27l6-6a7 7 0 00-10-10l-6 6" />
                </svg>
                <em>Automatic</em>
                <h3>No half-finished payments</h3>
                <p>On Stellar, the sale and the payment happen together. If one fails, neither goes through.</p>
              </div>
              <div>
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <path d="M6 40h36M10 32h28M24 6v18M16 17l8 8 8-8" />
                </svg>
                <em className="o">Optional</em>
                <h3>Keep a minimum</h3>
                <p>Want to leave some savings untouched? Set an amount and Snipbond will never spend below it.</p>
              </div>
            </div>
          </div>
        </section>
        <section id="demo">
          <div className="w">
            <div className="hd">
              <h2>Everything in one app</h2>
              <p>See your savings, pay someone, save the people you pay often and download your history.</p>
            </div>
            <a className="pn ap" href="/app" aria-label="Open the app">
              <img loading="lazy" src="/img/app-home.avif" width="1200" height="750" alt="Snipbond app showing total savings, bonds and recent payments" />
              <img loading="lazy" className="s2" src="/img/app-pay.avif" width="560" height="723" alt="Payment review in the app" />
            </a>
          </div>
        </section>
        <section id="proof">
          <div className="w">
            <div className="hd">
              <h2>Test payments you can check</h2>
              <p>Every line is a finished payment on a test network. Open one to see the public record.</p>
            </div>
            <div className="pn">
              <table className="pr">
                <thead>
                  <tr>
                    <th>Paid from</th>
                    <th>Arrived on</th>
                    <th className="hm">Received</th>
                    <th>Record</th>
                  </tr>
                </thead>
                <tbody id="tx">
                  {proof.payments.map((p) => (
                    <tr key={p.url}>
                      <td>{p.from}</td>
                      <td>{p.network}</td>
                      <td className="hm">{p.received}</td>
                      <td>
                        <a href={p.url} target="_blank" rel="noopener">
                          View payment
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
        <section id="faq">
          <div className="w">
            <div className="hd">
              <h2>Common questions</h2>
              <p>What people usually want to know before their first payment.</p>
            </div>
            <div className="pn fq">
              <details open>
                <summary>Do I have to sell my bonds before I pay?</summary>
                <p>
                  No. Type the amount, check it and approve. Snipbond sells just enough of your bonds at the current
                  price and sends the dollars for you. The savings that earn least pay first, unless you choose
                  which ones to use.
                </p>
              </details>
              <details>
                <summary>What is a tokenized bond?</summary>
                <p>
                  It is a digital token backed by a government bond. You keep it in a crypto wallet, and you can start
                  with a few dollars instead of buying a whole bond.
                </p>
              </details>
              <details>
                <summary>Where do I buy bonds?</summary>
                <p>
                  You buy bonds from the issuer or on the Stellar market. Snipbond lets you spend them. To try it today,
                  the app gives you free test bonds.
                </p>
              </details>
              <details>
                <summary>What does it cost, and how long does it take?</summary>
                <p>
                  On Stellar, less than one cent and under 10 seconds. To another network, about 6 to 15 cents and
                  usually under 25 seconds. Snipbond itself is free while it runs on the test network.
                </p>
              </details>
              <details>
                <summary>Does the other person need Snipbond too?</summary>
                <p>
                  No. They just need a wallet address on Stellar, Solana, Base, Arbitrum, Ethereum, Polygon or Avalanche.
                </p>
              </details>
              <details>
                <summary>Why would someone get XLM instead of dollars?</summary>
                <p>
                  On Stellar, a wallet has to turn USDC on before it can receive it, and a new wallet needs a first deposit
                  of XLM before it is active at all. XLM, Stellar&apos;s own currency, reaches both. So we tell you which
                  of the two it is, ask you first, then send XLM of the same value. The other person does nothing.
                </p>
              </details>
              <details>
                <summary>Can Snipbond touch my money?</summary>
                <p>No. Your bonds stay in your own wallet, and nothing moves until you approve it there.</p>
              </details>
              <details>
                <summary>Can the value of my bonds go down?</summary>
                <p>
                  Yes. Bond prices move, and bonds from Mexico, Brazil and the UK also follow their own currency. You
                  could end up with less than you put in.
                </p>
              </details>
              <details>
                <summary>What happens if a payment fails?</summary>
                <p>
                  On Stellar, nothing is sold and you keep your bonds. For another network the sale comes first, so if
                  sending does not start, the dollars stay in your wallet and you can try again.
                </p>
              </details>
              <details>
                <summary>Can I use it with real money today?</summary>
                <p>
                  Not yet. Snipbond runs on a test network with test tokens, so you can try everything without risking
                  any money.
                </p>
              </details>
            </div>
          </div>
        </section>
      </main>
      <footer>
        <div className="w">
          <div className="fg">
            <div className="fb">
              <Logo />
              <p>
                Pay from your savings.
                <br />
                The rest keeps earning.
              </p>
              <a className="bt" href="/app">
                Open app
              </a>
            </div>
            <div className="fl">
              <h3>Product</h3>
              <a href="#how">How it works</a>
              <a href="#bonds">Bonds</a>
              <a href="#control">Safety</a>
            </div>
            <div className="fl">
              <h3>Resources</h3>
              <a href="#proof">Test payments</a>
              <a href="#faq">FAQ</a>
              <a href="https://github.com/SannyDermawan/Snipbond#readme" target="_blank" rel="noopener">
                Documentation
              </a>
              <a href="https://github.com/SannyDermawan/Snipbond" target="_blank" rel="noopener">
                GitHub
              </a>
            </div>
            <div className="fl">
              <h3>Built on</h3>
              <a href="https://stellar.org" target="_blank" rel="noopener">
                Stellar
              </a>
              <a href="https://www.circle.com" target="_blank" rel="noopener">
                Circle
              </a>
              <a href="https://www.etherfuse.com" target="_blank" rel="noopener">
                Etherfuse
              </a>
            </div>
          </div>
          <div className="wm" id="wm" aria-hidden="true">
            <span>Snipbond</span>
          </div>
          <div className="fn">
            <p>
              Runs on test networks only. Not financial advice. Not affiliated with any government, Etherfuse, Ondo or
              Circle.
            </p>
            <p>
              MIT licensed
              <br />
              Built for Stellar Hacks: Full Orbit
            </p>
          </div>
        </div>
      </footer>
      <LandingMotion />
    </>
  );
}
