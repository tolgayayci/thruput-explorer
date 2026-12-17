import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Kontur as K } from "@tx/kontur";
import { api, type AddrEvent, type AddressPage, type SpecView, type TxSummary } from "../lib/api";
import { useApi, useApp, useTitle } from "../lib/state";
import { fmtInt, plural, short } from "../lib/format";
import { toStrkey } from "../lib/strkey";
import { Layout } from "../components/Shell";
import { Addr, Ago, BlockLink, Copy, Crumbs, Icon, KV, Loading, Panel, Table, TxLink, TxStatus, What, useAddrText } from "../components/ui";
import { Btn, ErrorPanel, NotFoundView } from "./NotFound";

type Timed<T> = T & { time?: number | null };
type Incoming = { hash: string; height: string; from: string | null; amount: string | null; symbol: string; ok: boolean };

const KIND_LABEL: Record<string, string> = { account: "Account", contract: "Contract", token: "Token", "native-token": "Token", unknown: "Address" };

export function Address() {
  const { addr = "" } = useParams();
  const { data, error, loading, reload } = useApi<AddressPage>(`/address/${encodeURIComponent(addr)}`);
  const txt = useAddrText();
  useTitle(data ? `${data.name ?? KIND_LABEL[data.kind]} ${short(txt(data.address))}` : "Address");
  const crumbs = <Crumbs items={[{ label: "Home", to: "/" }, ...(data && data.kind !== "account" ? [{ label: "Contracts", to: "/contracts" }] : []), { label: error ? "Invalid address" : data ? data.name ?? short(txt(data.address)) : short(addr) }]} />;
  if (loading) return <Layout>{crumbs}<Loading label="Reading the address" /></Layout>;
  if (error || !data) {
    if (error && ["bad-address", "bad-strkey", "hex-address"].includes(error.kind)) return <Layout>{crumbs}<AddressInvalid input={addr} kind={error.kind} /></Layout>;
    return <Layout>{crumbs}{error && <ErrorPanel error={error} onRetry={reload} />}</Layout>;
  }
  return <Layout>{crumbs}<AddressView key={data.address} d={data} /></Layout>;
}

function AddressInvalid({ input, kind }: { input: string; kind: string }) {
  const why = kind === "hex-address"
    ? "Thruput has no 0x… addresses. Accounts and contracts are 32 bytes written in Base58, or as a Z… StrKey."
    : kind === "bad-strkey"
      ? "It starts like a Z… StrKey, but the checksum or length does not match. One character is probably mistyped."
      : "It is neither a Base58 address (32 bytes) nor a Z… StrKey (56 characters).";
  return (
    <NotFoundView icon="wallet" plate="mint" code="400" type="Address" title="This is not a valid address" text={why}
      query={{ label: "You entered", value: input }}
      actions={<><Btn to="/" primary icon="search">Search again</Btn><Btn to="/contracts">Browse contracts</Btn></>}
      why={[
        { t: "Two spellings, one address", d: <>Base58 like <code>DaYpM9…DyPP</code>, or StrKey like <code>ZC5OIY…EYTQ</code>. Both work.</> },
        { t: "Copied from another chain", d: "Ethereum-style 0x addresses and Stellar G…/C… keys are not Thruput addresses." },
        { t: "Cut off", d: "A Base58 address is 32–44 characters; a StrKey is exactly 56." },
      ]} />
  );
}

function AddressView({ d }: { d: AddressPage }) {
  const { fmt } = useApp();
  const isAccount = d.kind === "account";
  const alt = fmt === "strkey" ? d.address : d.strkey ?? toStrkey(d.address);
  const main = fmt === "strkey" ? d.strkey ?? d.address : d.address;
  const cnt = (n: number, more: boolean) => (n ? `${n}${more ? "+" : ""}` : undefined);
  const tabs = [
    ...(isAccount || (d.sent?.txs.length ?? 0) > 0 ? [{ id: "txs", label: "Transactions", count: d.sent ? cnt(d.sent.txs.length, !!d.sent.next) : undefined }] : []),
    ...(isAccount ? [{ id: "in", label: "Received", count: d.incoming ? cnt(d.incoming.txs.length, !!d.incoming.next) : undefined }] : []),
    ...(!isAccount ? [{ id: "events", label: d.kind === "native-token" || d.kind === "token" ? "Transfers & events" : "Events", count: d.events ? cnt(d.events.events.length, !!d.events.next) : undefined }] : []),
    ...(d.spec ? [{ id: "spec", label: "Contract spec" }] : []),
  ];
  const [tab, setTab] = useState(tabs[0]?.id ?? "txs");
  const lastSent = d.sent?.txs[0] as Timed<TxSummary> | undefined;
  const lastIn = d.incoming?.txs[0] as Timed<Incoming> | undefined;
  const iface = d.spec?.interfaces.map((i) => i.name).filter((n) => n !== "ERC20Metadata") ?? [];
  return (
    <>
      <div className="ahead">
        <K.Identicon value={d.address} size={56} label={`Identicon for ${d.address}`} />
        <div style={{ minWidth: 0 }}>
          <div className="ptitle">
            <h1>{d.kind === "token" && d.token?.name ? d.token.name : d.name && !isAccount ? d.name : KIND_LABEL[d.kind]}</h1>
            <span className="boxed">{isAccount ? "DefaultWallet" : d.kind === "native-token" ? "Native token · ERC20" : iface.join(" · ") || (d.specStatus === "spec" ? "Contract" : "No spec")}</span>
          </div>
          <div className="ahead__addr"><span className="mono break">{main}</span><Copy value={main} label="address" /></div>
          {alt && <div className="ahead__alt"><span>{fmt === "strkey" ? "Base58" : "StrKey"}</span><span className="mono break">{alt}</span><Copy value={alt} label={fmt === "strkey" ? "Base58 address" : "StrKey"} /></div>}
        </div>
      </div>

      <div className="grid2 grid2--even">
        <Panel icon="info" plate="blue" title="Overview">
          <KV rows={[
            { k: "Balance", v: d.balance ? <><b className="mono" style={{ fontSize: 18 }}>{d.balance.formatted}</b><span className="hint">native tokens</span></> : <span className="hint">not available</span> },
            d.balance ? { k: "Base units", v: <><span className="mono">{fmtInt(d.balance.raw)}</span><span className="hint">1 token = 10,000,000</span></> } : null,
            { k: isAccount ? "Account type" : "Code", v: isAccount
              ? <span style={{ display: "grid" }}><span>Network default wallet</span><span className="hint">A smart wallet that runs the calls you sign</span></span>
              : <span style={{ display: "grid" }}><span>{d.kind === "native-token" ? "Built into the network" : d.size != null ? `${fmtInt(d.size)} bytes` : "–"}</span>{d.codeHash && <span className="hint mono">code {short(d.codeHash, 8, 6)}</span>}</span> },
            d.kind === "token" && d.token ? { k: "Token", v: <><b>{d.token.name ?? "–"}</b>{d.token.symbol && <span className="boxed">{d.token.symbol}</span>}{d.token.decimals != null && <span className="hint">{d.token.decimals} decimals</span>}</> } : null,
            !isAccount ? { k: "Spec", v: <><span>{d.specStatus === "spec" ? "Published" : d.specStatus === "builtin" ? "Built in" : d.specStatus === "unsupportedSchema" ? "Unsupported format" : "None"}</span>{d.schema != null && <span className="hint">schema v{d.schema}</span>}{d.spec && <span className="hint">{plural(d.spec.interfaces.reduce((a, i) => a + i.methods.length, 0), "method")} · {plural(d.spec.events.length, "event")}</span>}</> } : null,
          ]} />
        </Panel>
        <Panel icon="file" plate="mint" title="More info">
          <KV rows={isAccount ? [
            { k: "Last sent", v: lastSent ? <><TxLink hash={lastSent.hash} />{lastSent.time && <span className="hint"><Ago ms={lastSent.time} /></span>}</> : <span className="hint">never</span> },
            { k: "Last received", v: lastIn ? <><TxLink hash={lastIn.hash} />{lastIn.time && <span className="hint"><Ago ms={lastIn.time} /> · {lastIn.amount} {lastIn.symbol}</span>}</> : <span className="hint">no native-token transfers found</span> },
            { k: "Sent", v: d.sent ? <span className="mono">{d.sent.txs.length}{d.sent.next ? "+" : ""}</span> : "–" },
          ] : [
            { k: "Recent calls", v: d.recent ? <><span className="mono">{fmtInt(d.recent.calls)}</span><span className="hint">in the last {fmtInt(1200)} blocks we watched</span></> : <span className="hint">none seen recently</span> },
            d.recent && Object.keys(d.recent.methods).length ? { k: "Methods used", v: <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{Object.entries(d.recent.methods).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([m, n]) => <span key={m} className="boxed">{m}() · {fmtInt(n)}</span>)}</span> } : null,
            d.recent ? { k: "Last call", v: <><BlockLink h={d.recent.lastHeight} className="mono" /></> } : null,
            { k: "Latest event", v: d.events?.events[0] ? <><TxLink hash={d.events.events[0].hash} /><span className="hint">{d.events.events[0].name ?? "event"}{(d.events.events[0] as Timed<AddrEvent>).time ? <> · <Ago ms={(d.events.events[0] as Timed<AddrEvent>).time} /></> : null}</span></> : <span className="hint">none</span> },
          ]} />
        </Panel>
      </div>

      <section className="panel" aria-label="Activity">
        <div className="tech__tabs"><K.Tabs label="Address activity" value={tab} onChange={setTab} items={tabs} /></div>
        {tab === "txs" && <SentList d={d} />}
        {tab === "in" && <IncomingList d={d} />}
        {tab === "events" && <EventList d={d} />}
        {tab === "spec" && d.spec && <Spec spec={d.spec} />}
        <div className="panel__foot" style={{ color: "var(--muted-foreground)" }}>
          {tab === "in" ? "Received native-token transfers are found through Transfer events; the RPC lists only what an account sent itself."
            : tab === "events" ? "Events this contract emitted, newest first. The RPC has no index of calls into a contract, so events are the record."
              : tab === "spec" ? "Names, arguments and types come from the contract's published spec. This is how the explorer decodes calls without a hand-written list."
                : "Transactions this address signed and sent, newest first."}
        </div>
      </section>
    </>
  );
}

function useMore<T>(addr: string, what: string, first: { next: string | null } & Record<string, unknown>, key: string) {
  const [rows, setRows] = useState<T[]>((first[key] as T[]) ?? []);
  const [next, setNext] = useState(first.next);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setRows((first[key] as T[]) ?? []); setNext(first.next); }, [first, key]);
  const more = () => {
    if (!next) return;
    setBusy(true);
    api<{ next: string | null } & Record<string, T[]>>(`/address/${addr}/${what}?cursor=${next}`).then((p) => { setRows((r) => [...r, ...(p[key] ?? [])]); setNext(p.next); setBusy(false); }, () => setBusy(false));
  };
  return { rows, next, busy, more };
}

const More = ({ next, busy, more, n }: { next: string | null; busy: boolean; more: () => void; n: number }) =>
  next ? <div className="more"><button type="button" className="knt-btn knt-btn--secondary knt-btn--sm" onClick={more} disabled={busy}>{busy ? "Loading…" : "Load older"}</button><span className="muted" style={{ fontSize: 13 }}>{fmtInt(n)} shown</span></div> : null;

function SentList({ d }: { d: AddressPage }) {
  const m = useMore<Timed<TxSummary>>(d.address, "txs", d.sent ?? { txs: [], next: null }, "txs");
  return (
    <>
      <Table rows={m.rows} rowKey={(t) => t.hash} empty={<><b>No transactions sent</b>This address has not signed any transaction.</>}
        cols={[
          { key: "h", label: "Transaction", cls: "c-main", render: (t) => <><TxLink hash={t.hash} /><span className="sub">{t.time ? <Ago ms={t.time} /> : ""}</span></> },
          { key: "w", label: "What it did", cls: "c-wide", render: (t) => <What category={t.category} text={t.text} /> },
          { key: "b", label: "Block", render: (t) => <BlockLink h={t.height} /> },
          { key: "io", label: "", mlabel: "Direction", cls: "c-hide-m", render: () => <span className="io io--out">OUT</span> },
          { key: "to", label: "To", render: (t) => t.target ? <Addr a={t.target.address} name={t.target.name} /> : <span className="muted">–</span> },
          { key: "s", label: "Status", cls: "c-side", render: (t) => <TxStatus status={t.status} /> },
        ]} />
      <More {...m} n={m.rows.length} />
    </>
  );
}

function IncomingList({ d }: { d: AddressPage }) {
  const m = useMore<Timed<Incoming>>(d.address, "incoming", (d.incoming as unknown as { txs: Incoming[]; next: string | null }) ?? { txs: [], next: null }, "txs");
  return (
    <>
      <Table rows={m.rows} rowKey={(t) => t.hash} empty={<><b>Nothing received{m.next ? " in the newest events" : ""}</b>{m.next ? "Older transfers may exist; load older to keep looking." : "No native-token transfers into this address."}</>}
        cols={[
          { key: "h", label: "Transaction", cls: "c-main", render: (t) => <><TxLink hash={t.hash} /><span className="sub">{t.time ? <Ago ms={t.time} /> : ""}</span></> },
          { key: "w", label: "What happened", cls: "c-wide", render: (t) => <What category="transfer" text={`Received ${t.amount ?? "?"} ${t.symbol}`} /> },
          { key: "b", label: "Block", render: (t) => <BlockLink h={t.height} /> },
          { key: "io", label: "", mlabel: "Direction", cls: "c-hide-m", render: () => <span className="io io--in">IN</span> },
          { key: "f", label: "From", render: (t) => <Addr a={t.from} /> },
          { key: "s", label: "Status", cls: "c-side", render: (t) => <TxStatus status={t.ok ? "success" : "failed"} /> },
        ]} />
      <More {...m} n={m.rows.length} />
    </>
  );
}

function EventList({ d }: { d: AddressPage }) {
  const txt = useAddrText();
  const m = useMore<Timed<AddrEvent>>(d.address, "events", d.events ?? { events: [], next: null }, "events");
  return (
    <>
      <Table rows={m.rows} rowKey={(e) => `${e.hash}:${e.seq}`} empty={<><b>No events{m.next ? " yet" : ""}</b>{m.next ? "Load older to keep looking." : "This contract has not emitted any event."}</>}
        cols={[
          { key: "h", label: "Transaction", cls: "c-main", render: (e) => <><TxLink hash={e.hash} /><span className="sub">{e.time ? <Ago ms={e.time} /> : ""}</span></> },
          { key: "e", label: "Event", cls: "c-wide", render: (e) => e.token
            ? <What category="transfer" text={`${e.token.kind === "mint" ? "Minted" : "Transfer"} ${e.token.amount} ${e.token.symbol}`} sub={<>{e.token.from ? <>{short(txt(e.token.from))} → </> : ""}{e.token.to ? short(txt(e.token.to)) : ""}</>} />
            : <What category={e.ok ? "call" : "failed"} text={e.name ?? "Unknown event"} sub={e.fields.map((f) => `${f.name}: ${f.address ? short(txt(f.value)) : f.value}`).join(" · ")} /> },
          { key: "b", label: "Block", render: (e) => <BlockLink h={e.height} /> },
          { key: "s", label: "Tx status", cls: "c-side", render: (e) => <TxStatus status={e.ok ? "success" : "failed"} /> },
        ]} />
      <More {...m} n={m.rows.length} />
    </>
  );
}

function Spec({ spec }: { spec: SpecView }) {
  return (
    <div className="spec">
      {spec.interfaces.map((i) => (
        <div key={i.name}>
          <h3><Icon name="contract" size={16} />{i.name}{i.version && <span className="boxed">v{i.version}</span>}<span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>{plural(i.methods.length, "method")}</span></h3>
          <ul>
            {i.methods.map((m) => (
              <li key={m.name}>
                <b>{m.name}</b>(<span>{m.args.map((a, k) => <span key={k}>{k ? ", " : ""}{a.name}: <span className="ty">{a.type}</span></span>)}</span>)
                {m.returns && m.returns !== "()" && <> → <span className="ty">{m.returns}</span></>}
                {m.effect && <span className="boxed" style={{ marginLeft: "auto" }}>{m.effect}</span>}
              </li>
            ))}
            {i.errors.length > 0 && <li><span className="muted">errors</span> {i.errors.join(", ")}</li>}
          </ul>
        </div>
      ))}
      {spec.events.length > 0 && (
        <div>
          <h3><Icon name="file" size={16} />Events</h3>
          <ul>{spec.events.map((e) => <li key={e.name}><b>{e.name}</b>({e.fields.map((f, k) => <span key={k}>{k ? ", " : ""}{f.name}: <span className="ty">{f.type}</span></span>)})</li>)}</ul>
        </div>
      )}
      <p className="muted" style={{ fontSize: 13, margin: "12px 0 0" }}>{plural(spec.types, "named type")} defined. <Link to="/contracts">Other contracts</Link></p>
    </div>
  );
}
