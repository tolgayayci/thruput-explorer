import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { Kontur as K } from "@tx/kontur";
import type { CallView, EventView, TxDetail, TxPage } from "../lib/api";
import { useApi, useApp, useTitle } from "../lib/state";
import { fmtInt, plural, short, utc } from "../lib/format";
import { Layout } from "../components/Shell";
import { Addr, Ago, Chip, Copy, Crumbs, FullAddr, gasPct, Icon, KV, Loading, Panel, Sic, useAddrText } from "../components/ui";
import { CodeBox } from "../components/Code";
import { Btn, ErrorPanel, NotFoundView, TxWatch } from "./NotFound";

export function Tx() {
  const { hash = "" } = useParams();
  const { data, error, loading, reload } = useApi<TxPage>(`/tx/${encodeURIComponent(hash)}`);
  useTitle(data ? `Transaction ${short(hash)}` : "Transaction");
  const crumbs = <Crumbs items={[{ label: "Home", to: "/" }, { label: "Transactions", to: "/txs" }, { label: error ? "Not found" : short(hash) }]} />;
  if (loading) return <Layout>{crumbs}<Loading label="Reading the transaction" /></Layout>;
  if (error || !data) {
    if (error && (error.kind === "no-tx" || error.kind === "bad-hash")) return <Layout>{crumbs}<TxNotFound hash={hash} bad={error.kind === "bad-hash"} onFound={reload} /></Layout>;
    return <Layout>{crumbs}{error && <ErrorPanel error={error} onRetry={reload} />}</Layout>;
  }
  return <Layout>{crumbs}<TxView page={data} /></Layout>;
}

function TxNotFound({ hash, bad, onFound }: { hash: string; bad: boolean; onFound: () => void }) {
  const { status } = useApp();
  const net = status?.network ?? "this network";
  const found = useCallback(() => onFound(), [onFound]);
  return (
    <NotFoundView icon="arrow" plate="yellow" type="Transaction"
      title={bad ? "Not a transaction hash" : "Transaction not found"}
      text={bad
        ? <>This does not look like a transaction hash. Thruput hashes are <b>32 bytes in Base58</b>, usually 43 or 44 characters.</>
        : <>No transaction with this hash is on <b>{net}</b>. We asked the JSON-RPC node directly.</>}
      query={{ label: "Transaction hash", value: hash }}
      extra={bad ? undefined : <TxWatch hash={hash} onFound={found} />}
      actions={<><Btn onClick={onFound} primary icon="refresh">Check again</Btn><Btn to="/txs">Latest transactions</Btn></>}
      why={[
        { t: "It was sent a moment ago", d: "A new block comes about every 2 seconds. We keep checking the next 15 blocks." },
        { t: "It is from before a reset", d: "Futurenet can be reset; older transactions then no longer exist." },
        { t: "It is on another network", d: `This explorer reads ${status?.rpc ?? "one RPC"} only.` },
        { t: "The hash is mistyped", d: <>Hashes are Base58: no <code>0</code>, <code>O</code>, <code>I</code> or <code>l</code>.</> },
      ]} />
  );
}

const callName = (c: CallView) => `${c.targetName ?? c.iface ?? short(c.target)}.${c.method ?? c.selector}`;
const argText = (c: CallView, txt: (a: string) => string) => c.args.map((a) => (a.address ? short(txt(a.value)) : a.value.length > 24 ? `${a.value.slice(0, 22)}…` : a.value)).join(", ");

function TxView({ page }: { page: TxPage }) {
  const { tx, block } = page;
  const txt = useAddrText();
  const failed = tx.status === "failed";
  const confirmations = Number(page.tip) - Number(tx.height);
  const isWallet = tx.root?.iface === "DefaultWallet" && tx.root.method === "execute";
  const calls = isWallet ? tx.callViews : tx.root ? [tx.root] : [];
  const main = calls[0];
  const moves = tx.eventViews.filter((e) => e.token);
  const others = page.blockTxCount != null ? page.blockTxCount - 1 : null;

  return (
    <>
      <div className="ptitle">
        <h1>Transaction details</h1>
        {failed ? <span className="pill pill--bad"><Icon name="x" size={12} />Reverted</span> : <span className="pill pill--ok"><Icon name="check" size={12} />Success</span>}
        <Link className="pill" to={`/block/${tx.height}`}>Block {fmtInt(tx.height)}{block ? <> · <Ago ms={block.time} /></> : null}</Link>
      </div>

      <section className="panel" aria-label="In plain words">
        <div className="plain">
          <span className="plain__tag">In plain words</span>
          <p className="plain__text"><Plain tx={tx} isWallet={isWallet} calls={calls} /></p>
          <div className={`steps ${isWallet ? "" : "steps--3"}`}>
            <div className="stp"><small>1 · Signed by</small><b><Sic icon="wallet" plate="blue" size={14} /><span><Addr a={tx.from} link={false} /></span></b><small>{isWallet ? "Default wallet account" : "Account"}</small></div>
            {isWallet && <div className="stp"><small>2 · Wallet runs</small><b><Sic icon="wallet" plate="mint" size={14} /><span>DefaultWallet.execute</span></b><small>{plural(calls.length + tx.omittedCalls, "call")} inside{tx.mints ? ` · ${plural(tx.mints, "token")} attached` : ""}</small></div>}
            <div className="stp"><small>{isWallet ? 3 : 2} · {calls.length > 1 ? "Calls" : tx.category === "deploy" ? "Deploy" : "Contract call"}</small><b><Chip category={failed ? "failed" : tx.category} size="sm" /><span>{main ? `${main.targetName ?? main.iface ?? short(txt(main.target))}.${main.method ?? "call"}(${argText(main, txt)})` : tx.deploys ? "New contract" : "–"}</span></b><small>{fmtInt(tx.gasUsed)} gas used{calls.length > 1 ? ` · +${calls.length - 1} more` : ""}</small></div>
            <div className={`stp ${failed ? "stp--bad" : "stp--ok"}`}><small>{isWallet ? 4 : 3} · Result</small><b><span className={`chip chip--sm ${failed ? "chip--failed" : ""}`} style={failed ? undefined : { background: "var(--success)" }}>{failed ? "×" : "✓"}</span><span>{failed ? tx.failure?.name ?? "Reverted" : tx.category === "deploy" && tx.target ? `New contract ${tx.target.name ?? short(txt(tx.target.address))}` : main?.returns != null ? `Returned ${main.returns}` : "Succeeded"}</span></b><small>{failed ? "reverted · no state change" : `${plural(tx.events, "event")} emitted`}</small></div>
          </div>
        </div>
      </section>

      <Panel icon="info" plate="blue" title="Overview">
        <KV rows={[
          { k: "Transaction hash", v: <span className="full"><span>{tx.hash}</span><Copy value={tx.hash} label="transaction hash" /></span> },
          { k: "Status", v: <>
            <span className="boxed boxed--ok">Committed</span>
            {failed ? <K.Status state="failed" size="sm">Reverted</K.Status> : <K.Status state="success" size="sm">Success</K.Status>}
            {failed && tx.failure && <span className="mono" style={{ color: "var(--destructive)", fontWeight: 600 }}>{tx.failure.name ?? "abort"}{tx.failure.value ? ` (${tx.failure.value})` : ""}</span>}
            <span className="hint">{failed ? "the contract aborted · no state changes kept" : `execution result: ${tx.result}`}</span>
          </> },
          { k: "Block", v: <>
            <Link to={`/block/${tx.height}`} className="mono">{fmtInt(tx.height)}</Link>
            <span className="boxed">{fmtInt(confirmations)} confirmation{confirmations === 1 ? "" : "s"}</span>
            {others != null && others > 0 && <span className="hint">ran in parallel with {fmtInt(others)} other transaction{others === 1 ? "" : "s"}</span>}
            {others == null && page.blockBusy && <span className="hint">a busy block (200+ transactions)</span>}
          </> },
          { k: "Timestamp", v: block ? <><Ago ms={block.time} /><span className="hint">{utc(block.time)}</span></> : "–", sep: true },
          { k: "From", v: <><FullAddr a={tx.from} /><span className="boxed">{isWallet ? "Default wallet" : "Account"}</span></> },
          tx.category === "deploy" && tx.target ? { k: "Created contract", v: <><FullAddr a={tx.target.address} name={tx.target.name} /><span className="boxed">new</span></> }
            : main ? { k: "Interacted with", v: <><FullAddr a={main.target} name={main.targetName} />{calls.length > 1 && <span className="hint">+{calls.length - 1} more below</span>}</> } : null,
          main ? { k: "Method", v: <><span className="boxed">{main.method ?? main.selector}({main.args.map((a) => a.name).join(", ")})</span>{isWallet && <span className="hint">via DefaultWallet.execute</span>}</>, sep: true } : null,
          { k: "Value moved", v: moves.length ? <span style={{ display: "grid", gap: 4 }}>{moves.map((e) => <TokenMoveLine key={e.index} e={e} />)}</span> : <><span className="mono">0</span><span className="hint">no tokens moved</span></> },
          { k: "Transaction fee", v: <><span className="mono">0</span><span className="hint">Thruput charges no gas fees</span></> },
          { k: "Gas limit & usage", v: <span className="mono">{fmtInt(tx.gasLimit)} | {fmtInt(tx.gasUsed)} ({gasPct(tx.gasUsed, tx.gasLimit)})</span> },
          tx.deploys ? { k: "Deploys", v: plural(tx.deploys, "contract") } : null,
          { k: "Events", v: tx.events ? <a href="#events">{plural(tx.events, "event")}</a> : <span className="hint">none</span> },
        ]} />
      </Panel>

      <Panel icon="terminal" plate="mint" title="Call trace" desc="Decoded from the transaction body and each contract's spec">
        <div className="trace">
          <ul>
            <TraceNode c={tx.root} failed={failed} tx={tx} top>
              {isWallet && calls.length > 0 && (
                <ul>{calls.map((c, i) => <TraceNode key={i} c={c} failed={failed && i === calls.length - 1} tx={tx} />)}{tx.omittedCalls > 0 && <li className="muted">+{tx.omittedCalls} more calls not shown</li>}</ul>
              )}
            </TraceNode>
          </ul>
        </div>
      </Panel>

      {tx.eventViews.length > 0 && (
        <Panel icon="file" plate="yellow" title="Events" desc={`${plural(tx.eventViews.length, "event")}, decoded with the emitting contract's spec`} id="events">
          <div className="evs">{tx.eventViews.map((e) => <EventItem key={e.index} e={e} />)}</div>
        </Panel>
      )}

      <Technical tx={tx} isWallet={isWallet} calls={calls} />
    </>
  );
}

function Plain({ tx, isWallet, calls }: { tx: TxDetail; isWallet: boolean; calls: CallView[] }) {
  const txt = useAddrText();
  const who = <><span>{isWallet ? "The wallet " : "The account "}</span><code>{short(txt(tx.from))}</code></>;
  const failed = tx.status === "failed";
  const c = calls[0];
  let what: ReactNode;
  if (tx.category === "deploy" && tx.target) {
    const moved = tx.eventViews.find((e) => e.token && e.token.to === tx.target!.address);
    what = <> deployed a new contract{tx.target.name ? <>, <b>{tx.target.name}</b>,</> : ""} at <code>{short(txt(tx.target.address))}</code>{moved?.token ? <> and funded it with {moved.token.amount} {moved.token.symbol} for storage</> : null}.</>;
  } else if (tx.category === "transfer" || (tx.category === "failed" && /^Tried to send|^Sent/.test(tx.text))) {
    what = <> {tx.text.replace(/^Sent/, "sent").replace(/^Tried/, "tried")}.</>;
  } else if (tx.deploys && !c) {
    what = <> deployed {plural(tx.deploys, "new contract")}.</>;
  } else if (c) {
    const name = c.targetName ?? c.iface;
    what = <> asked {name ? <>the <b>{name}</b> contract</> : <>contract <code>{short(txt(c.target))}</code></>} to run <code>{c.method ?? c.selector}({argText(c, txt)})</code>{!failed && c.returns != null ? <>, which returned <b>{c.returns}</b></> : ""}.{calls.length > 1 ? <> It made {calls.length - 1} more call{calls.length > 2 ? "s" : ""} in the same transaction.</> : null}</>;
  } else what = <> sent a transaction.</>;
  return (
    <>
      {who}{what}{" "}
      {failed
        ? <><b>The contract refused{tx.failure?.name ? `: ${tx.failure.name}${tx.failure.value ? ` (${tx.failure.value})` : ""}` : ""}.</b> The transaction is recorded in block {fmtInt(tx.height)}, but nothing changed and no fee was charged.</>
        : <>It succeeded in block {fmtInt(tx.height)}{tx.events ? ` and emitted ${plural(tx.events, "event")}` : ""}. No fee was charged.</>}
    </>
  );
}

function TokenMoveLine({ e }: { e: EventView }) {
  const t = e.token!;
  return (
    <span style={{ display: "inline-flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <b className="mono">{t.amount}</b> <Link to={`/address/${e.address}`}>{t.symbol}</Link>
      {t.kind === "mint" ? <span className="hint">minted to</span> : <><span className="hint">from</span><Addr a={t.from} /><span className="hint">to</span></>}
      <Addr a={t.to} />
    </span>
  );
}

function TraceNode({ c, failed, tx, top, children }: { c: CallView | null; failed: boolean; tx: TxDetail; top?: boolean; children?: ReactNode }) {
  const txt = useAddrText();
  const [open, setOpen] = useState(true);
  if (!c) return <li className="muted">The transaction body is not available from this RPC.</li>;
  const showArgs = !top && c.args.length > 0;
  return (
    <li>
      <div className="tnode">
        {top && children ? (
          <button type="button" className="copy" aria-expanded={open} aria-label={open ? "Collapse" : "Expand"} onClick={() => setOpen((o) => !o)}><Icon name={open ? "chevron-down" : "chevron-right"} size={14} /></button>
        ) : <Chip category={failed ? "failed" : c.targetKind === "native-token" || c.targetKind === "token" ? "transfer" : "call"} size="sm" />}
        <span className="tnode__m"><Link to={`/address/${c.target}`}>{c.targetName ?? c.iface ?? short(txt(c.target))}</Link>.{c.method ?? c.selector}({top ? "…" : ""})</span>
        <span className="tnode__a">{top ? short(txt(c.target)) : `${fmtInt(c.gasLimit)} gas limit`}</span>
        <span className="tnode__r">{failed ? <K.Status state="failed" size="sm">{top ? "Reverted" : tx.failure?.name ?? "Aborted"}</K.Status> : <K.Status state="success" size="sm">{top ? "Success" : "Returned"}</K.Status>}</span>
      </div>
      {showArgs && (
        <dl className="targs">
          {c.args.map((a, i) => <ArgRow key={i} name={a.name} type={a.type} value={a.value} address={a.address} />)}
        </dl>
      )}
      {!top && c.returns != null && !failed && <div className="tret">→ {c.returns}</div>}
      {!top && failed && tx.failure && <div className="tret tret--bad">→ abort {tx.failure.name ?? ""}{tx.failure.value ? ` (${tx.failure.value})` : ""} <span className="muted">{tx.failure.raw}</span></div>}
      {!top && c.note && <div className="tret" style={{ color: "var(--muted-foreground)" }}>{c.note}</div>}
      {open && children}
    </li>
  );
}

function ArgRow({ name, type, value, address }: { name: string; type: string; value: string; address?: boolean }) {
  return (
    <>
      <dt>{name}{type ? <span className="muted">: {type}</span> : null}</dt>
      <dd>{address ? <Addr a={value} full /> : value}</dd>
    </>
  );
}

function EventItem({ e }: { e: EventView }) {
  return (
    <div className="ev">
      <span className="ev__n">{e.index}</span>
      <div style={{ minWidth: 0 }}>
        <div className="ev__h"><b>{e.name ?? "Unknown event"}</b><span className="muted">from</span><Addr a={e.address} name={e.contractName} ident /></div>
        {e.fields.length > 0 ? (
          <dl>{e.fields.map((f, i) => e.token && /^(amount|value)$/.test(f.name)
            ? <ArgRow key={i} name={f.name} type={f.type} value={`${e.token.amount} ${e.token.symbol}  (${f.value} base units)`} />
            : <ArgRow key={i} name={f.name} type={f.type} value={f.value} address={f.address} />)}</dl>
        ) : (
          <dl><dt>topics</dt><dd>{e.topics.join(" ")}</dd><dt>data</dt><dd>{e.data}</dd></dl>
        )}
      </div>
    </div>
  );
}

function Technical({ tx, isWallet, calls }: { tx: TxDetail; isWallet: boolean; calls: CallView[] }) {
  const { status } = useApp();
  const [tab, setTab] = useState("decoded");
  const decoded = useMemo(() => ({
    wallet: isWallet ? "DefaultWallet.execute" : undefined,
    calls: calls.map((c) => ({
      target: c.target, contract: c.targetName ?? undefined, method: c.method, entrypoint: c.selector, gas_limit: Number(c.gasLimit),
      args: Object.fromEntries(c.args.map((a) => [a.name, a.value])), returns: c.returns ?? undefined,
    })),
    outcome: { result: tx.result, gas_used: Number(tx.gasUsed), ...(tx.failure ? { error: `${tx.failure.name ?? "abort"}${tx.failure.value ? `(${tx.failure.value})` : ""}`, abortData: tx.failure.raw } : {}) },
    events: tx.eventViews.map((e) => ({ name: e.name, address: e.address, fields: Object.fromEntries(e.fields.map((f) => [f.name, f.value])) })),
  }), [tx, isWallet, calls]);
  const invocation = tx.root ? { target: tx.root.target, interface: tx.root.iface, method: tx.root.method, entrypoint: tx.root.selector, gas_limit: Number(tx.root.gasLimit), args: Object.fromEntries(tx.root.args.map((a) => [a.name, a.value])) } : null;
  return (
    <Panel icon="settings" plate="blue" title="Technical details" desc={<>Raw data as the network returned it. RPC: <span className="mono">{status?.rpc ?? "–"}</span></>}>
      <div className="tech__tabs">
        <K.Tabs label="Technical views" value={tab} onChange={setTab} items={[
          { id: "decoded", label: "Decoded" }, { id: "invocation", label: "Invocation" }, { id: "receipt", label: "Raw receipt" }, { id: "xdr", label: "Transaction XDR" },
        ]} />
      </div>
      {tab === "decoded" && <CodeBox lang="json" value={decoded} />}
      {tab === "invocation" && <CodeBox lang="json" value={invocation} />}
      {tab === "receipt" && <CodeBox lang="json" value={tx.receiptJson} />}
      {tab === "xdr" && (tx.input.available && tx.input.xdr
        ? <CodeBox lang="hex" text={tx.input.xdr} wrap />
        : <div className="empty"><b>Not available</b>{tx.input.reason ?? "This RPC does not return the transaction body."}</div>)}
    </Panel>
  );
}
