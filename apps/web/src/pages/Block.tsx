import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Kontur as K } from "@tx/kontur";
import { api, type BlockPage, type TxSummary } from "../lib/api";
import { useApi, useApp, useTitle } from "../lib/state";
import { fmtInt, plural, short, utc } from "../lib/format";
import { Layout } from "../components/Shell";
import { Addr, Ago, Chip, Copy, Crumbs, FullAddr, groupClass, Icon, KV, Loading, MixBar, Panel, Sic, Table, TxLink, TxStatus, What, useAddrText } from "../components/ui";
import { Btn, ErrorPanel, NotFoundView } from "./NotFound";

export function Block() {
  const { height = "" } = useParams();
  const h = height.replace(/[,_\s]/g, "").replace(/^#/, "");
  const { data, error, loading, reload } = useApi<BlockPage>(`/block/${encodeURIComponent(h)}`);
  useTitle(`Block #${/^\d+$/.test(h) ? fmtInt(h) : h}`);
  const { hash } = useLocation();
  useEffect(() => { if (data && hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [data, hash]);
  const crumbs = <Crumbs items={[{ label: "Home", to: "/" }, { label: "Blocks", to: "/blocks" }, { label: error ? "Not found" : /^\d+$/.test(h) ? fmtInt(h) : h }]} />;
  if (loading) return <Layout>{crumbs}<Loading label="Reading the block" /></Layout>;
  if (error || !data) {
    if (error && ["future-block", "no-block", "bad-height"].includes(error.kind)) return <Layout>{crumbs}<BlockNotFound h={h} kind={error.kind} tip={String(error.body.tip ?? "")} onArrive={reload} /></Layout>;
    return <Layout>{crumbs}{error && <ErrorPanel error={error} onRetry={reload} />}</Layout>;
  }
  return <Layout>{crumbs}<BlockView key={data.block.height} page={data} /></Layout>;
}

function BlockNotFound({ h, kind, tip, onArrive }: { h: string; kind: string; tip: string; onArrive: () => void }) {
  const { status, tip: liveTip, subscribe } = useApp();
  const cur = liveTip?.height ?? tip;
  const ahead = kind === "future-block" && cur ? Number(h) - Number(cur) : 0;
  const secs = ahead * (status?.stats.blockTime ?? 2);
  useEffect(() => subscribe((ev) => { if (ev.type === "block" && kind === "future-block" && BigInt(ev.block.height) >= BigInt(h)) onArrive(); }), [subscribe, kind, h, onArrive]);
  const eta = secs < 90 ? `about ${Math.max(2, Math.round(secs))} seconds` : secs < 5400 ? `about ${Math.round(secs / 60)} minutes` : secs < 172800 ? `about ${Math.round(secs / 3600)} hours` : `about ${fmtInt(Math.round(secs / 86400))} days`;
  if (kind === "bad-height") {
    return <NotFoundView icon="block" plate="blue" code="400" type="Block" title="Not a block number"
      text={<>Blocks are numbered from 1 upwards. Use digits only, for example <b>/block/{cur || "1"}</b>.</>}
      query={{ label: "You asked for", value: h }}
      actions={<><Btn to={cur ? `/block/${cur}` : "/blocks"} primary icon="arrow">Latest block</Btn><Btn to="/blocks">All blocks</Btn></>} />;
  }
  if (kind === "future-block") {
    return <NotFoundView icon="block" plate="blue" type="Block" title={`Block #${fmtInt(h)} does not exist yet`}
      text={<>The chain is at <b>#{fmtInt(cur)}</b>. This block is {fmtInt(ahead)} block{ahead === 1 ? "" : "s"} ahead, {eta} away at the current pace.</>}
      extra={ahead <= 30 ? <div className="watch"><div className="watch__h"><b><i className="dot dot--warn" aria-hidden="true" /> Waiting for it</b><span>{fmtInt(Math.max(0, ahead))} to go</span></div><p>This page opens the block as soon as it is produced.</p></div> : undefined}
      actions={<><Btn to={`/block/${cur}`} primary icon="arrow">Latest block #{fmtInt(cur)}</Btn><Btn to="/blocks">All blocks</Btn></>}
      why={[
        { t: "It is in the future", d: "Heights only exist once a block is produced, about every 2 seconds." },
        { t: "A typo", d: "Check the number of digits; heights are not padded." },
        { t: "A reset", d: "After a Futurenet reset, heights start again from 1." },
      ]} />;
  }
  return <NotFoundView icon="block" plate="blue" type="Block" title={`No record of block #${fmtInt(h)}`}
    text={<>The RPC node has no data for this height. {h === "0" ? "Genesis (block 0) has no block record; the chain starts at block 1." : "It may have been pruned or never existed on this chain."}</>}
    actions={<><Btn to="/block/1" primary>Block 1</Btn><Btn to="/blocks">All blocks</Btn></>} />;
}

function BlockView({ page }: { page: BlockPage }) {
  const b = page.block;
  const txt = useAddrText();
  const [txs, setTxs] = useState<(TxSummary & { time?: number })[]>(page.txs);
  const [next, setNext] = useState(page.next);
  const [more, setMore] = useState(false);
  const [count, setCount] = useState<number | null>(page.txCount);
  const { tip } = useApp();
  const tipH = tip?.height ?? page.tip;
  useEffect(() => {
    if (count != null) return;
    const ac = new AbortController();
    api<{ txCount: number }>(`/block/${b.height}/count`, ac.signal).then((r) => setCount(r.txCount), () => {});
    return () => ac.abort();
  }, [b.height, count]);
  const loadMore = () => {
    if (!next) return;
    setMore(true);
    api<BlockPage>(`/block/${b.height}?cursor=${next}`).then((p) => { setTxs((t) => [...t, ...p.txs]); setNext(p.next); setMore(false); }, () => setMore(false));
  };
  const groups = page.mix?.groups ?? [];
  const failed = groups.filter((g) => g.category === "failed").reduce((a, g) => a + g.n, 0);
  const sampled = page.mix?.sampled ?? 0;
  const n = count ?? null;
  const gasSum = txs.reduce((a, t) => a + (Number(t.gasUsed) || 0), 0);
  const allLoaded = !next && n != null && txs.length >= n;
  const senders = new Set(txs.map((t) => t.from)).size;
  const h = Number(b.height);

  return (
    <>
      <div className="ptitle">
        <h1><span className="dim">Block </span>#{fmtInt(b.height)}</h1>
        <div className="ptitle__end">
          <Link className="navbtn" to={`/block/${h - 1}`} aria-disabled={h <= 1} aria-label="Previous block"><Icon name="chevron-left" size={14} />{fmtInt(h - 1)}</Link>
          <Link className="navbtn" to={`/block/${h + 1}`} aria-disabled={BigInt(b.height) >= BigInt(tipH)} aria-label="Next block">{fmtInt(h + 1)}<Icon name="chevron-right" size={14} /></Link>
        </div>
      </div>

      <section className="panel" aria-label="In plain words">
        <div className="plain">
          <span className="plain__tag">In plain words</span>
          <p className="plain__text">
            {n === 0 ? <>About <Ago ms={b.time} />, this block was produced <b>empty</b>: nobody sent a transaction. Blocks are made every ~2 seconds either way.</>
              : <>
                <Ago ms={b.time} /> this block carried <b>{n == null ? "200+ transactions" : plural(n, "transaction")}</b>{allLoaded && senders ? <> from <b>{plural(senders, "account")}</b></> : null}.{" "}
                {groups.slice(0, 3).map((g, i) => <span key={g.key}>{i ? ", " : ""}<b>{fmtInt(g.n)}</b> {g.category === "failed" ? <>failed (<code>{g.label}</code>)</> : g.label}</span>)}
                {groups.length > 3 ? `, and ${groups.length - 3} other kinds` : ""}
                {sampled && n != null && sampled < n ? ` (in the first ${fmtInt(sampled)})` : ""}.{" "}
                {failed ? <>{failed} failed and changed nothing. </> : "Everything we decoded succeeded. "}No fees were charged.
              </>}
          </p>
          {n !== 0 && (
            <div className="cnts">
              {groups.slice(0, 4).map((g) => <span className="cnt" key={g.key}><span className={`chip chip--sm ${groupClass(g)}`} style={{ color: g.category === "transfer" ? "var(--ink)" : "#fff" }}>{g.category === "failed" ? "×" : g.category === "transfer" ? "⇄" : g.category === "deploy" ? "+" : "ƒ"}</span>{fmtInt(g.n)} {g.label}</span>)}
              <span className="cnt"><span className="chip chip--sm" style={{ background: "var(--plate-yellow)", color: "var(--ink)" }}>0</span>no fees charged</span>
              {n != null && n > 1 && <span className="cnt"><span className="chip chip--sm" style={{ background: "var(--plate-blue)", color: "var(--ink)" }}>‖</span>all {fmtInt(n)} ran in parallel</span>}
            </div>
          )}
        </div>
        {txs.length > 0 && <Lanes txs={txs.slice(0, 60)} total={n} />}
      </section>

      <Panel icon="info" plate="blue" title="Overview">
        <KV rows={[
          { k: "Block height", v: <span className="mono">{fmtInt(b.height)}</span> },
          { k: "Status", v: <><K.Status state="success" size="sm">Committed</K.Status><span className="hint">{fmtInt(Number(tipH) - h)} blocks on top</span></> },
          { k: "Timestamp", v: <><Ago ms={b.time} /><span className="hint">{utc(b.time)}</span></> },
          { k: "Proposer", v: <><FullAddr a={b.proposer} /><span className="hint">validator</span></> },
          { k: "Transactions", v: <><a href="#txs" className="mono">{n == null ? "counting…" : plural(n, "transaction")}</a>{sampled > 0 && <span className="hint">{failed ? `${fmtInt(sampled - failed)} succeeded · ${failed} reverted` : "all succeeded"}{n != null && sampled < n ? ` in the first ${fmtInt(sampled)}` : ""}</span>}</> },
          { k: "Execution", v: <><span>Parallel</span><span className="hint">All transactions read the same starting state. Listed by hash; there is no execution order.</span></> },
          { k: "Gas used", v: <><span className="mono">{fmtInt(gasSum)}</span><span className="hint">{allLoaded ? "" : `in the ${fmtInt(txs.length)} listed · `}gas is free on Thruput; limits reserve capacity</span></> },
          { k: "Block hash", v: <HashLine v={b.hash} /> },
          { k: "Parent hash", v: <HashLine v={b.prevHash} to={h > 1 ? `/block/${h - 1}` : undefined} /> },
          { k: "Transaction root", v: <HashLine v={b.txsHash} /> },
          { k: "Storage root", v: <HashLine v={b.storageHash} /> },
          { k: "Events root", v: <HashLine v={b.eventsHash} /> },
          { k: "Config hash", v: <HashLine v={b.configHash} /> },
          { k: "Network hash", v: <HashLine v={b.networkHash} /> },
          { k: "Protocol", v: <><span className="mono">{b.protocol}</span><span className="hint">header protocol{b.upgrades ? ` · ${plural(b.upgrades, "upgrade")} in this block` : ""}</span></> },
        ]} />
      </Panel>

      <Panel icon="arrow" plate="yellow" title="Transactions" id="txs"
        desc={n == null ? "Listed by hash. Counting the full block…" : `Listed by hash; they ran in parallel, so there is no order. ${txs.length < n ? `Showing ${fmtInt(txs.length)} of ${fmtInt(n)}.` : ""}`}>
        <Table rows={txs} rowKey={(t) => t.hash} empty={<><b>No transactions</b>This block is empty.</>}
          cols={[
            { key: "h", label: "Transaction", cls: "c-main", render: (t) => <TxLink hash={t.hash} /> },
            { key: "w", label: "What it did", cls: "c-wide", render: (t) => <What category={t.category} text={t.text} /> },
            { key: "f", label: "From", render: (t) => <Addr a={t.from} /> },
            { key: "c", label: "Contract", render: (t) => t.target ? <><Addr a={t.target.address} name={t.target.name} /><span className="sub">{t.target.name ? short(txt(t.target.address)) : ""}</span></> : <span className="muted">–</span> },
            { key: "g", label: "Gas used", num: true, render: (t) => fmtInt(t.gasUsed) },
            { key: "s", label: "Result", cls: "c-side", render: (t) => <TxStatus status={t.status} /> },
          ]} />
        {next && <div className="more"><button type="button" className="knt-btn knt-btn--secondary knt-btn--sm" onClick={loadMore} disabled={more}>{more ? "Loading…" : `Load ${n != null ? fmtInt(Math.min(50, n - txs.length)) : 50} more`}</button><span className="muted" style={{ fontSize: 13 }}>{fmtInt(txs.length)}{n != null ? ` of ${fmtInt(n)}` : ""} shown</span></div>}
      </Panel>
    </>
  );
}

function HashLine({ v, to }: { v: string; to?: string }) {
  return <span className="full">{to ? <Link to={to}>{v}</Link> : <span>{v}</span>}<Copy value={v} label="hash" /></span>;
}

function Lanes({ txs, total }: { txs: TxSummary[]; total: number | null }) {
  const txt = useAddrText();
  const rows = useMemo(() => txs.slice(0, 24), [txs]);
  const max = Math.log10(Math.max(10, ...rows.map((t) => Number(t.gasUsed) || 1)));
  return (
    <div className="lanes">
      <div className="lanes__head">
        <h3>Parallel execution</h3>
        <p>Every transaction starts from the same state at the left line. Bar length = work done (gas, log scale).</p>
      </div>
      <div className="lane-list">
        {rows.map((t) => (
          <Link key={t.hash} to={`/tx/${t.hash}`} className="lane" title={`${t.text} · by ${txt(t.from)}`}>
            <span className="lane__bar"><i className={t.status === "failed" ? "bg-failed" : groupClass({ key: `call:${t.target?.name ?? t.target?.address ?? ""}`, category: t.category })} style={{ width: `${Math.max(3, (Math.log10(Number(t.gasUsed) || 1) / max) * 100)}%` }} /></span>
            <span className="lane__lbl"><Chip category={t.category} size="sm" /><span className="lane__t">{t.text}{t.status === "failed" ? " · failed" : ""}</span><span className="lane__g">{fmtInt(t.gasUsed)}</span></span>
          </Link>
        ))}
      </div>
      {(total ?? txs.length) > rows.length && <p className="lanes__more">Showing {rows.length} of {total == null ? "200+" : fmtInt(total)} lanes. The full list is below.</p>}
    </div>
  );
}

