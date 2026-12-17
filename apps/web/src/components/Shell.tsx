// Page chrome: header with nav / address format / network, and the community-project footer.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useApp } from "../lib/state";
import { fmtInt, utc } from "../lib/format";
import { SearchBox } from "./Search";
import { Copy, Icon } from "./ui";

export const REPO = "https://github.com/tolgayayci/thruput-explorer";
const REPO_LABEL = "tolgayayci/thruput-explorer";

const NAV = [
  { to: "/", label: "Home", icon: "home", match: (p: string) => p === "/" },
  { to: "/blocks", label: "Blocks", icon: "block", match: (p: string) => p.startsWith("/block") },
  { to: "/txs", label: "Transactions", icon: "arrow", match: (p: string) => p.startsWith("/tx") },
  { to: "/contracts", label: "Contracts", icon: "contract", match: (p: string) => p.startsWith("/contracts") },
] as const;

const Gh = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
);

function FmtToggle() {
  const { fmt, setFmt } = useApp();
  return (
    <div className="seg" role="group" aria-label="Address format">
      <button type="button" aria-pressed={fmt === "base58"} onClick={() => setFmt("base58")} title="Show addresses in Base58">Base58</button>
      <button type="button" aria-pressed={fmt === "strkey"} onClick={() => setFmt("strkey")} title="Show addresses as Z… StrKey">StrKey</button>
    </div>
  );
}

function NetworkButton() {
  const { status, statusError, connected, tip } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", on);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", on); document.removeEventListener("keydown", key); };
  }, [open]);
  const starting = statusError?.kind === "starting";
  const name = status?.network ?? (starting ? "Starting" : statusError ? "Offline" : "Connecting");
  const dot = starting ? "dot--warn" : statusError || status?.error ? "dot--bad" : !connected ? "dot--warn" : "";
  return (
    <div ref={ref} className="netwrap">
      <button type="button" className="netbtn" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)} title="Network">
        <i className={`dot ${dot}`} aria-hidden="true" />
        <span className="netbtn__name">{name}</span>
        <Icon name="chevron-down" size={14} />
      </button>
      {open && (
        <div className="netpop" role="dialog" aria-label="Network">
          <h4><i className={`dot ${dot}`} aria-hidden="true" />{name}</h4>
          <dl>
            <dt>RPC</dt><dd className="mono" style={{ display: "flex", gap: 8, alignItems: "center" }}>{status?.rpc ?? "–"}{status?.rpc && <Copy value={status.rpc} label="RPC URL" />}</dd>
            <dt>Latest block</dt><dd className="mono">{tip ? <Link to={`/block/${tip.height}`} onClick={() => setOpen(false)}>#{fmtInt(tip.height)}</Link> : "–"}</dd>
            <dt>Release</dt><dd>{status?.version ? `${status.version.release} · wire ${status.version.wire}` : "–"}</dd>
            <dt>Live feed</dt><dd>{connected ? "Connected" : "Reconnecting…"}</dd>
            {status?.error && (<><dt>Problem</dt><dd style={{ color: "var(--destructive)" }}>{status.error}</dd></>)}
            {statusError && !starting && (<><dt>Problem</dt><dd style={{ color: "var(--destructive)" }}>{statusError.message}</dd></>)}
          </dl>
          <p>This explorer reads one network, set when it starts. To use a local devnet run it with <code>--rpc-url http://host.docker.internal:9545</code>.</p>
        </div>
      )}
    </div>
  );
}

/** The ThruputScan mark ("Fast lens"): a lens with speed lines behind it. Same drawing as public/favicon.svg. */
export function LogoMark({ className, size = 40 }: { className?: string; size?: number }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <line x1="37.5" y1="30.5" x2="44.5" y2="37.5" stroke="#0e0f12" strokeWidth="6" strokeLinecap="round" />
      <circle cx="29" cy="22" r="11" fill="#ffd02a" stroke="#0e0f12" strokeWidth="4.5" />
      <circle cx="25.5" cy="18.5" r="3" fill="#ffffff" />
      <g stroke="#2338e0" strokeWidth="4" strokeLinecap="round">
        <line x1="5" y1="15" x2="12.5" y2="15" />
        <line x1="2.5" y1="22" x2="12.5" y2="22" />
        <line x1="7" y1="29" x2="12.5" y2="29" />
      </g>
    </svg>
  );
}

export function Header({ home }: { home?: boolean }) {
  const { pathname } = useLocation();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    if (!menu) return;
    const on = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMenu(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", on);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", on); document.removeEventListener("keydown", key); };
  }, [menu]);
  return (
    <div className="hdr" ref={ref}>
      <header className="knt-appbar">
        <Link className="knt-appbar__brand" to="/" aria-label="ThruputScan home">
          <LogoMark className="brandmark" />
          <span className="knt-appbar__product">Thruput<span className="brand-scan">Scan</span></span>
        </Link>
        <nav className="knt-appbar__nav" aria-label="Main">
          {NAV.map((n) => <Link key={n.to} to={n.to} className="knt-appbar__link" aria-current={n.match(pathname) ? "page" : undefined}><Icon name={n.icon} size={16} />{n.label}</Link>)}
        </nav>
        <div className="knt-appbar__end">
          <FmtToggle />
          {!home && <div className="hsearch"><SearchBox size="sm" slash /></div>}
          <NetworkButton />
          <button type="button" className="menubtn" aria-expanded={menu} aria-controls="mnav" aria-label="Menu" onClick={() => setMenu((m) => !m)}>
            <Icon name={menu ? "x" : "more"} size={20} />
          </button>
        </div>
      </header>
      <div className="mnav" id="mnav" hidden={!menu}>
        <nav aria-label="Main">
          {NAV.map((n) => <Link key={n.to} to={n.to} aria-current={n.match(pathname) ? "page" : undefined}><Icon name={n.icon} size={18} />{n.label}</Link>)}
        </nav>
        <div className="mnav__opt"><span>Addresses</span><FmtToggle /></div>
      </div>
      {!home && <div className="msearch" style={{ marginTop: 12 }}><SearchBox size="sm" /></div>}
    </div>
  );
}

export function Footer() {
  const { status } = useApp();
  return (
    <footer className="dfoot">
      <span className="dfoot__tag"><Icon name="alert" size={12} />Community project</span>
      <span>Not run by the Thruput team or SDF.{status && status.network !== "Futurenet" ? ` Reading ${status.network.toLowerCase()}.` : " Futurenet can be reset at any time."}</span>
      {status?.tip?.time && <span className="dfoot__snap">Data: {status.rpc.replace(/^https?:\/\//, "")} · {utc(status.tip.time, false).replace(/^.*\d{4} /, "")}</span>}
      <a className="dfoot__gh" href={REPO} target="_blank" rel="noreferrer"><Gh />{REPO_LABEL}</a>
    </footer>
  );
}

export function Layout({ home, children }: { home?: boolean; children: ReactNode }) {
  return (
    <div className="wrap">
      <Header home={home} />
      <main className={`page ${home ? "" : "subpage"}`} id="main">{children}</main>
      <Footer />
    </div>
  );
}
