// Not-found and error states: one layout, a segmented badge (icon · 404 · type), reasons on the right.
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { IconName } from "@tx/kontur";
import { api, type ApiError } from "../lib/api";
import { useApp, useTitle } from "../lib/state";
import { fmtInt } from "../lib/format";
import { Layout } from "../components/Shell";
import { SearchBox } from "../components/Search";
import { Copy, Crumbs, Icon, Loading } from "../components/ui";

type Plate = "yellow" | "blue" | "coral" | "mint";

export function NotFoundView(p: {
  icon: IconName; plate: Plate; code?: string; type: string; title: string; text: ReactNode;
  query?: { label: string; value: string }; extra?: ReactNode; actions?: ReactNode;
  why?: { t: string; d: ReactNode }[]; whyTitle?: string;
}) {
  return (
    <>
      <section className="panel nfx" aria-labelledby="nf-title">
        <div className="nf">
          <span className="nfb" aria-hidden="true">
            <span className="nfb__i" style={{ background: `var(--plate-${p.plate})` }}><Icon name={p.icon} size={16} /></span>
            <span className="nfb__c">{p.code ?? "404"}</span>
            <span>{p.type}</span>
          </span>
          <h1 id="nf-title">{p.title}</h1>
          <p>{p.text}</p>
          {p.query && (
            <div style={{ width: "100%" }}>
              <div style={{ font: "600 13px/18px var(--font-sans)", marginBottom: 6 }}>{p.query.label}</div>
              <div className="nfq"><span className="mono break">{p.query.value}</span><Copy value={p.query.value} label={p.query.label} /></div>
            </div>
          )}
          {p.extra}
          {p.actions && <div className="nf__acts">{p.actions}</div>}
        </div>
        {p.why && (
          <aside className="nfwhy">
            <h2>{p.whyTitle ?? "Why this can happen"}</h2>
            <ol>
              {p.why.map((w, i) => <li key={i}><span className="nfwhy__n">{i + 1}</span><div><b>{w.t}</b><span>{w.d}</span></div></li>)}
            </ol>
          </aside>
        )}
      </section>
      <section className="panel" style={{ padding: "18px 20px" }} aria-label="Search">
        <SearchBox />
      </section>
    </>
  );
}

export const Btn = ({ to, onClick, children, primary, icon }: { to?: string; onClick?: () => void; children: ReactNode; primary?: boolean; icon?: IconName }) =>
  to ? <Link to={to} className={`knt-btn knt-btn--lg ${primary ? "knt-btn--primary" : "knt-btn--secondary"}`}>{icon && <Icon name={icon} size={18} />}<span className="knt-btn__label">{children}</span></Link>
    : <button type="button" onClick={onClick} className={`knt-btn knt-btn--lg ${primary ? "knt-btn--primary" : "knt-btn--secondary"}`}>{icon && <Icon name={icon} size={18} />}<span className="knt-btn__label">{children}</span></button>;

export function NotFound() {
  useTitle("Page not found");
  const path = typeof window !== "undefined" ? window.location.pathname : "";
  return (
    <Layout>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Not found" }]} />
      <NotFoundView icon="slash" plate="coral" type="Page" title="This page does not exist"
        text={<>There is nothing at this address. Explorer links look like <b>/block/123</b>, <b>/tx/&lt;hash&gt;</b> and <b>/address/&lt;address&gt;</b>.</>}
        query={{ label: "Requested path", value: path }}
        actions={<><Btn to="/" primary icon="arrow">Go to the home page</Btn><Btn to="/blocks">Latest blocks</Btn></>}
        why={[
          { t: "The link was cut off", d: "Hashes and addresses are long; a missing character breaks the link." },
          { t: "It is an address from another explorer", d: "Routes follow explorer.thruput.network: /tx, /block, /address." },
          { t: "Search instead", d: "Paste a block number, hash, address or contract name below." },
        ]} />
    </Layout>
  );
}

/** Any other API failure: the RPC is down, the server is starting, or something unexpected. */
export function ErrorPanel({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const starting = error.kind === "starting";
  const offline = error.kind === "offline" || error.status === 502 || error.status === 503;
  return (
    <section className="panel nfx nfx--fill" role="alert">
      <div className="nf">
        <span className="nfb" aria-hidden="true">
          <span className="nfb__i" style={{ background: starting ? "var(--plate-yellow)" : "var(--plate-coral)" }}><Icon name={starting ? "clock" : "alert"} size={16} /></span>
          <span className="nfb__c">{error.status || "—"}</span>
          <span>{starting ? "Starting" : offline ? "Network" : "Error"}</span>
        </span>
        <h1>{starting ? "The explorer is starting" : offline ? "The network is not answering" : "Something went wrong"}</h1>
        <p>{starting ? "It is reading the latest blocks from the network. This page opens by itself in a few seconds." : `${error.message} ${offline ? "The JSON-RPC node may be restarting or unreachable. Data shown elsewhere may be a few seconds old." : ""}`}</p>
        {starting ? <Loading label="Waiting for the first blocks" /> : onRetry && <div className="nf__acts"><Btn onClick={onRetry} primary icon="refresh">Try again</Btn><Btn to="/">Home</Btn></div>}
      </div>
    </section>
  );
}

/** Polls for a transaction that may land in the next blocks; calls onFound when it does. */
export function TxWatch({ hash, onFound }: { hash: string; onFound: () => void }) {
  const { tip, subscribe } = useApp();
  const [start] = useState(() => (tip ? Number(tip.height) : 0));
  const [seen, setSeen] = useState(0);
  const [done, setDone] = useState(false);
  const total = 15;
  useEffect(() => { if (seen >= total) setDone(true); }, [seen]);
  useEffect(() => subscribe((ev) => {
    if (ev.type !== "block" || done) return;
    api(`/tx/${hash}`).then(() => onFound(), () => {});
    setSeen((s) => s + 1);
  }), [subscribe, hash, onFound, done]);
  return (
    <div className={`watch ${done ? "watch--done" : ""}`} aria-live="polite">
      <div className="watch__h"><b><i className={`dot ${done ? "" : "dot--warn"}`} aria-hidden="true" /> {done ? "Stopped watching" : "Still watching new blocks"}</b><span>{Math.min(seen, total)} of {total} blocks checked{start ? ` since #${fmtInt(start)}` : ""}</span></div>
      <div className="watch__bar"><i style={{ width: `${(Math.min(seen, total) / total) * 100}%` }} /></div>
      <p>{done ? "It did not appear in the next 15 blocks. Check the hash, or try again." : "If it lands in one of them, this page opens it for you."}</p>
    </div>
  );
}
