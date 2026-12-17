import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { BlockSummary, Home as HomeData, MixGroup, Status, TxSummary } from "../lib/api";
import { useApi, useApp, useTitle } from "../lib/state";
import { ago, duration, fmtInt, hhmm, plural, short, utc } from "../lib/format";
import { Layout } from "../components/Shell";
import { SearchBox } from "../components/Search";
import { Addr, Ago, BlockLink, Chip, Copy, groupClass, Icon, MixBar, Panel, Sic, SkelRows, Table, TxLink, TxStatus, What, useAddrText } from "../components/ui";
import { ErrorPanel } from "./NotFound";

type Tx = TxSummary & { time?: number | null };

export function Home() {
  useTitle("");
  const { data, error, reload } = useApi<HomeData>("/home");
  const { subscribe, status: liveStatus } = useApp();
  const [blocks, setBlocks] = useState<BlockSummary[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [activity, setActivity] = useState<HomeData["activity"]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!data) return;
    setBlocks(data.blocks);
    setTxs(data.txs);
    setActivity(data.activity);
  }, [data]);

  useEffect(() => subscribe((ev) => {
    if (ev.type === "reset") { reload(); return; }
    if (ev.type !== "block") return;
    const b = ev.block;
    setBlocks((bs) => [b, ...bs.filter((x) => x.height !== b.height)].sort((x, y) => Number(y.height) - Number(x.height)).slice(0, 10));
    if (ev.txs.length) {
      const add = ev.txs.map((t) => ({ ...t, time: t.time ?? b.time })).reverse();
      setTxs((ts) => [...add, ...ts.filter((t) => !add.some((a) => a.hash === t.hash))].slice(0, 12));
      setFresh(new Set(add.map((t) => t.hash).concat(b.height)));
    } else setFresh(new Set([b.height]));
    setActivity((a) => {
      const last = a[a.length - 1];
      if (last && last[0] >= Number(b.height)) return a;
      return [...a, [Number(b.height), b.txCount, b.more ? 1 : 0, b.time] as [number, number, number, number]].slice(-1200);
    });
  }), [subscribe, reload]);

  const status: Status | null = liveStatus && data && liveStatus.now >= data.status.now ? liveStatus : data?.status ?? liveStatus;

  return (
    <Layout home>
      <section className="panel" style={{ padding: "18px 20px" }} aria-label="Search">
        <SearchBox slash />
        <JumpChips blocks={blocks} txs={txs} status={status} />
      </section>

      {error && !data ? <ErrorPanel error={error} onRetry={reload} /> : (
        <>
          <StatsStrip status={status} blocks={blocks} />
          <div className="grid-main">
            <ExecutingNow blocks={blocks} txs={txs} />
            <NetworkCard status={status} blocks={blocks} />
          </div>
          <Activity activity={activity} status={status} />
          <BurstRow status={status} />
          <div className="grid2 grid2--even">
            <LatestBlocks blocks={blocks} loading={!data} fresh={fresh} />
            <LatestTxs txs={txs} loading={!data} fresh={fresh} />
          </div>
        </>
      )}
    </Layout>
  );
}

function JumpChips({ blocks, txs, status }: { blocks: BlockSummary[]; txs: Tx[]; status: Status | null }) {
  const txt = useAddrText();
  const b = blocks[0];
  const t = txs[0];
  const contract = txs.find((x) => x.target && x.target.name)?.target ?? txs.find((x) => x.target)?.target;
  return (
    <div className="jmp">
      <span className="jmp-l">Jump to latest</span>
      {b && <Link className="jc" to={`/block/${b.height}`}><span className="tag tag--block">Block</span><span className="jc-v">#{fmtInt(b.height)}</span></Link>}
      {t && <Link className="jc" to={`/tx/${t.hash}`}><span className="tag tag--tx">Transaction</span><span className="jc-v">{short(t.hash)}</span></Link>}
      {t && <Link className="jc" to={`/address/${t.from}`}><span className="tag tag--address">Address</span><span className="jc-v">{short(txt(t.from), 6, 4)}</span></Link>}
      {contract && <Link className="jc" to={`/address/${contract.address}`}><span className="tag tag--contract">Contract</span><span className="jc-v">{contract.name ?? short(txt(contract.address))}</span></Link>}
      {status && <Link className="jc" to={`/address/${status.nativeToken}`}><span className="tag tag--token">Token</span><span className="jc-v">Native token</span></Link>}
    </div>
  );
}

function StatsStrip({ status, blocks }: { status: Status | null; blocks: BlockSummary[] }) {
  const b = blocks[0];
  const s = status?.stats;
  const w = s?.window;
  return (
    <section className="panel" aria-label="Network statistics">
      <div className="cells">
        <div className="cell">
          <Sic icon="block" plate="blue" size={20} />
          <div>
            <div className="cell__l">Block height</div>
            <div className="cell__v">{b ? fmtInt(b.height) : "–"}</div>
            <div className="cell__s">{b ? <>hash <Link to={`/block/${b.height}`} className="mono">{short(b.hash)}</Link></> : " "}</div>
          </div>
        </div>
        <div className="cell">
          <Sic icon="clock" plate="yellow" size={20} />
          <div>
            <div className="cell__l">Block time</div>
            <div className="cell__v">{s?.blockTime ? s.blockTime.toFixed(2) : "–"}<small>s</small></div>
            <div className="cell__s">avg, last 100 blocks</div>
          </div>
        </div>
        <div className="cell">
          <Sic icon="arrow" plate="coral" size={20} />
          <div>
            <div className="cell__l">Transactions</div>
            <div className="cell__v">{w ? fmtInt(w.txs) : "–"}{w?.partial ? "+" : ""}</div>
            <div className="cell__s" title={w ? `in the last ${duration(w.seconds)}` : undefined}>{s?.txPerSec != null ? `${s.txPerSec.toFixed(1)} tx/s · ` : ""}{w ? `last ${duration(w.seconds)}` : " "}</div>
          </div>
        </div>
        <div className="cell">
          <Sic icon="coin" plate="mint" size={20} />
          <div>
            <div className="cell__l">Fees</div>
            <div className="cell__v">0</div>
            <div className="cell__s">no gas fees</div>
          </div>
        </div>
        <div className="cell">
          <Sic icon="settings" plate="blue" size={20} />
          <div>
            <div className="cell__l">Version</div>
            <div className="cell__v">{status?.version?.release ?? status?.version?.implementation ?? "–"}</div>
            <div className="cell__s">{status?.version ? `${status.version.release ? "" : "node · "}wire ${status.version.wire}` : " "}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

const ROWS = 6;
function ExecutingNow({ blocks, txs }: { blocks: BlockSummary[]; txs: Tx[] }) {
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState<{ b: BlockSummary; rows: Tx[] } | null>(null);
  const txt = useAddrText();
  const live = useMemo(() => {
    const b = blocks[0];
    if (!b) return null;
    return { b, rows: txs };
  }, [blocks, txs]);
  useEffect(() => { if (!paused) setFrozen(null); else if (live && !frozen) setFrozen(live); }, [paused, live, frozen]);
  const cur = paused ? frozen ?? live : live;
  const b = cur?.b;
  const own = cur ? cur.rows.filter((t) => t.height === b!.height) : [];
  const older = cur ? cur.rows.filter((t) => Number(t.height) < Number(b!.height)) : [];
  const shown = [...own.slice(0, ROWS), ...older.slice(0, Math.max(0, ROWS - own.length))];
  const gas = shown.map((t) => Number(t.gasUsed) || 1);
  const max = Math.log10(Math.max(10, ...gas));
  const gasSum = own.reduce((a, t) => a + (Number(t.gasUsed) || 0), 0);
  const count = b?.txCount ?? 0;
  return (
    <Panel icon="play" plate="blue" title="Executing now" desc="Transactions of the newest block. They run side by side from the same starting state."
      className="exec"
      acts={<>
        <span className={`live ${paused ? "live--off" : ""}`}><i className={`dot ${paused ? "dot--warn" : ""}`} aria-hidden="true" />{paused ? "PAUSED" : "LIVE"}</span>
        <button type="button" className="pausebtn" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>{paused ? "Resume" : "Pause"}</button>
      </>}>
      {!b ? <SkelRows n={6} /> : (
        <>
          <div className="exec__top">
            <h3><Link to={`/block/${b.height}`}>Block #{fmtInt(b.height)}</Link></h3>
            <span className="exec__meta">{b.more ? "200+ transactions" : plural(count, "transaction")}{own.length ? ` · ${fmtInt(gasSum)} gas` : ""} · <Ago ms={b.time} /></span>
          </div>
          <div className="exec__rows">
            {shown.length === 0 && <div className="empty"><b>An empty block</b>Nobody sent a transaction in this block. Blocks are made every ~2 seconds either way.</div>}
            {shown.map((t, i) => {
              const old = t.height !== b.height;
              const w = Math.max(4, (Math.log10(gas[i]!) / max) * 100);
              return (
                <Link key={t.hash} to={`/tx/${t.hash}`} className={`xrow ${old ? "xrow--old" : ""}`}>
                  <span className="xrow__w">
                    <Chip category={t.category} />
                    <span>
                      <span className="xrow__t">{t.text}</span>
                      <span className="xrow__s">{old ? `block #${fmtInt(t.height)} · ` : ""}by {short(txt(t.from))}</span>
                    </span>
                  </span>
                  <span className="xrow__bar" aria-hidden="true"><i className={t.status === "failed" ? "bg-failed" : groupClass({ key: `call:${t.target?.name ?? t.target?.address ?? ""}`, category: t.category })} style={{ width: `${w}%` }} /></span>
                  <span className="xrow__g">{fmtInt(t.gasUsed)}</span>
                </Link>
              );
            })}
          </div>
          <p className="exec__foot">
            {own.length > 1 ? `All ${own.length} shown ran at the same time; none waited for another. ` : ""}
            {older.length && own.length < ROWS ? "Faded rows are from the blocks before. " : ""}
            Bar length shows work done (gas, log scale).
            {count > own.length && own.length ? ` ${fmtInt(count - own.length)} more in the block.` : ""}
          </p>
        </>
      )}
    </Panel>
  );
}

function NetworkCard({ status, blocks }: { status: Status | null; blocks: BlockSummary[] }) {
  const txt = useAddrText();
  const proposer = blocks[0]?.proposer;
  const sameProposer = proposer && blocks.every((b) => b.proposer === proposer);
  const w = status?.stats.window;
  const fn = !status || status.network === "Futurenet"; // the faucet serves Futurenet only
  return (
    <Panel className="netcard" icon="info" plate="coral" title="Network" desc={status ? `${status.network}${status.network === "Futurenet" ? ", Thruput's preview network" : ""}` : "Connecting…"}>
      <div className="nk">
        <div className="nk-r"><span className="nk-l">Version</span><div><b>{status?.version ? `v${status.version.release ?? status.version.implementation}` : "–"}</b><small>{status?.version ? `wire ${status.version.wire} · node ${status.version.implementation}` : ""}</small></div></div>
        <div className="nk-r"><span className="nk-l">Current chain</span><div><b className="mono">{status?.genesis ? <Link to="/block/1">{short(status.genesis, 8, 6)}</Link> : "–"}</b><small>{status?.genesisTime ? `Started ${utc(status.genesisTime, false).replace(/ \d\d:\d\d:\d\d UTC$/, "")} (${ago(status.genesisTime)}). ` : ""}Block 1 hash: if it changes, the network was reset.</small></div></div>
        <div className="nk-r"><span className="nk-l">Validator</span><div><b className="mono" style={{ display: "flex", alignItems: "center", gap: 8 }}>{proposer ? <><Addr a={proposer} /><Copy value={txt(proposer)} label="validator address" /></> : "–"}</b><small>{proposer ? (sameProposer ? `Proposed every one of the last ${blocks.length} blocks.` : "Block proposer of the newest block.") : ""}</small></div></div>
        <div className="nk-r"><span className="nk-l">History</span><div><b>{w ? `Last ${fmtInt(w.blocks)} blocks live` : "–"}</b><small>{w ? `About ${duration(w.seconds)} of activity in memory. Older blocks and transactions load straight from JSON-RPC.` : ""}</small></div></div>
        <div className="nk-r"><span className="nk-l">Addresses</span><div><b>Base58 or Z… StrKey</b><small>Same account, two spellings. Switch in the header.</small></div></div>
      </div>
      <div className="endp">
        <b>Get started</b>
        <div className="endp__r"><span>JSON-RPC</span><code title={status?.rpc}>{status?.rpc ?? "–"}</code>{status?.rpc && <Copy value={status.rpc} label="RPC URL" />}</div>
        <div className="endp__links">
          {fn && <a href="https://faucet.thruput.network" target="_blank" rel="noreferrer"><Icon name="coin" size={15} />Get test tokens<Icon name="external" size={13} /></a>}
          <a href="https://www.thruput.network/docs/get-started/" target="_blank" rel="noreferrer"><Icon name="file" size={15} />Docs<Icon name="external" size={13} /></a>
        </div>
      </div>
    </Panel>
  );
}

function Activity({ activity, status }: { activity: HomeData["activity"]; status: Status | null }) {
  const nav = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1000);
  const [hover, setHover] = useState<{ i: number; x: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // One bar per block when it fits; otherwise buckets of a few blocks (the busiest block wins).
  const maxBars = Math.max(40, Math.floor(w / 3));
  const per = Math.max(1, Math.ceil(activity.length / maxBars));
  const bars = useMemo(() => {
    const out: { from: number; to: number; n: number; busy: boolean; time: number }[] = [];
    for (let i = 0; i < activity.length; i += per) {
      const g = activity.slice(i, i + per);
      const top = g.reduce((a, x) => (x[1] > a[1] || x[2] ? x : a), g[0]!);
      out.push({ from: g[0]![0], to: g[g.length - 1]![0], n: top[1], busy: g.some((x) => x[2] === 1 || x[1] >= 200), time: g[0]![3] });
    }
    return out;
  }, [activity, per]);
  const normal = bars.filter((b) => !b.busy).map((b) => b.n).sort((a, b) => a - b);
  const cap = Math.max(4, normal[Math.floor(normal.length * 0.98)] ?? 4);
  const first = activity.find((a) => a[3] > 1e12);
  const last = activity[activity.length - 1];
  const span = first && last ? (last[3] - first[3]) / 1000 : 0;
  const hb = hover ? bars[hover.i] : null;
  const busyRuns: { left: number; width: number }[] = [];
  bars.forEach((b, i) => {
    if (!b.busy) return;
    const prev = busyRuns[busyRuns.length - 1];
    if (prev && prev.left + prev.width === i) prev.width++;
    else busyRuns.push({ left: i, width: 1 });
  });
  return (
    <Panel icon="refresh" plate="mint" title="Activity"
      desc={activity.length ? `Transactions per block over the last ${fmtInt(activity.length)} blocks (about ${duration(span)})` : "Reading recent blocks…"}
      acts={<div className="act__legend"><span><i className="bg-call" />Normal traffic</span><span><i style={{ background: "#e0b030" }} />Load test, off the scale</span></div>}>
      <div className="act">
        <div className="act__plot" ref={ref} onMouseLeave={() => setHover(null)} role="img"
          aria-label={`Bar chart of transactions per block, ${activity.length} blocks. Typical block has up to ${cap} transactions.`}>
          {bars.length === 0 && <span className="skel" style={{ width: "100%", height: 60, alignSelf: "center" }} />}
          {busyRuns.filter((r) => r.width >= 3).map((r, k) => (
            <span key={k} className="act__burst" style={{ left: `${(r.left / bars.length) * 100}%` }}>Load test</span>
          ))}
          {bars.map((b, i) => (
            <i key={b.from} className={b.busy ? "busy" : b.n === 0 ? "zero" : ""}
              style={{ height: `${b.busy ? 100 : Math.max(b.n ? 4 : 0, Math.min(100, (b.n / cap) * 88))}%`, cursor: "pointer" }}
              onMouseEnter={(e) => setHover({ i, x: (e.currentTarget as HTMLElement).offsetLeft + (e.currentTarget as HTMLElement).offsetWidth / 2 })}
              onClick={() => nav(`/block/${b.from}`)} />
          ))}
          {hb && hover && (
            <span className="act__tip" style={{ left: Math.min(Math.max(hover.x, 80), w - 80) }}>
              {hb.from === hb.to ? `#${fmtInt(hb.from)}` : `#${fmtInt(hb.from)}–${fmtInt(hb.to)}`} · {hb.busy && hb.n >= 200 ? `${fmtInt(hb.n)}${hb.n === 200 ? "+" : ""}` : fmtInt(hb.n)} tx · {hhmm(hb.time)} UTC
            </span>
          )}
        </div>
        <div className="act__axis">
          {first && last ? [0, 0.25, 0.5, 0.75, 1].map((f) => <span key={f}>{hhmm(first[3] + (last[3] - first[3]) * f)}{f === 1 ? " UTC" : ""}</span>) : <span>&nbsp;</span>}
        </div>
        <details className="act__table">
          <summary>Show as table</summary>
          <Table
            rows={activity.slice(-20).reverse()}
            rowKey={(r) => String(r[0])}
            cols={[
              { key: "h", label: "Block", render: (r) => <BlockLink h={r[0]} /> },
              { key: "n", label: "Transactions", num: true, render: (r) => `${fmtInt(r[1])}${r[2] ? "+" : ""}` },
              { key: "t", label: "Time (UTC)", num: true, render: (r) => new Date(r[3]).toISOString().slice(11, 19) },
            ]} />
          <p className="muted" style={{ fontSize: 13 }}>Newest 20 blocks. {status?.stats.window.partial ? "A + means more than one page (200+) of transactions." : ""}</p>
        </details>
      </div>
    </Panel>
  );
}

function BurstRow({ status }: { status: Status | null }) {
  const b = status?.bursts?.[status.bursts.length - 1];
  const w = status?.stats.window;
  const live = !!b && b.to === status?.tip?.height;
  return (
    <section className="panel" aria-label="Load tests">
      <div className="burst">
        <span className="pill pill--lt">Load test</span>
        {b ? (
          <span className="burst__t">{live ? <>Running now, since {hhmm(b.start)} UTC</> : <>Last burst {hhmm(b.start)}–{hhmm(b.end)} UTC</>} · <span>{plural(b.blocks, "block")} · up to {fmtInt(b.peakTx ?? 0)}{b.peakMore ? "+" : ""} transactions per block</span></span>
        ) : (
          <span className="burst__t"><span>No load-test burst in the last {w ? duration(w.seconds) : "minutes"}. During one, blocks carry thousands of transactions.</span></span>
        )}
        {b && <span className="burst__end"><Link to={`/block/${b.peak ?? b.from}`}>Inspect the busiest block →</Link></span>}
      </div>
    </section>
  );
}

function legendOf(blocks: BlockSummary[]) {
  const seen = new Map<string, MixGroup>();
  for (const b of blocks) for (const g of b.mix?.groups ?? []) if (!seen.has(groupClass(g) + g.category)) seen.set(groupClass(g) + g.category, g);
  return [...seen.values()].slice(0, 5);
}

function LatestBlocks({ blocks, loading, fresh }: { blocks: BlockSummary[]; loading: boolean; fresh: Set<string> }) {
  const legend = legendOf(blocks);
  return (
    <Panel icon="block" plate="blue" title="Latest blocks" foot={<Link to="/blocks">View all blocks →</Link>}>
      {legend.length > 0 && <div className="legend">{legend.map((g) => <span key={g.key}><i className={groupClass(g)} />{g.category === "call" ? g.label.split(".")[0] : g.label}</span>)}</div>}
      {loading ? <SkelRows n={8} /> : (
        <Table rows={blocks} rowKey={(b) => b.height} rowClass={(b) => (fresh.has(b.height) ? "row--new" : undefined)}
          cols={[
            { key: "h", label: "Block", cls: "c-main", render: (b) => <><BlockLink h={b.height} /><span className="sub"><Ago ms={b.time} /></span></> },
            { key: "w", label: "What happened", cls: "c-wide cell-mix", render: (b) => <BlockMix b={b} /> },
            { key: "n", label: "Txs", num: true, cls: "c-side", render: (b) => <span title="transactions">{b.more ? "200+" : fmtInt(b.txCount)}<span className="sub">txs</span></span> },
          ]} />
      )}
    </Panel>
  );
}

export function BlockMix({ b }: { b: BlockSummary }) {
  const groups = b.mix?.groups ?? [];
  const failed = groups.filter((g) => g.category === "failed").reduce((a, g) => a + g.n, 0);
  const n = b.more ? "200+" : fmtInt(b.txCount);
  if (!b.txCount && !b.more) return <span className="muted">Empty block</span>;
  const sampled = b.mix?.sampled ?? 0;
  if (!sampled) return <><span className="t">{n} transaction{b.txCount === 1 && !b.more ? "" : "s"}</span><span className="sub">Decoding…</span></>;
  return (
    <>
      <span className="t">{n} transaction{b.txCount === 1 && !b.more ? "" : "s"} · {failed ? <span className="bad">{failed} failed</span> : <span className="ok">{sampled < b.txCount || b.more ? "sampled all succeeded" : "all succeeded"}</span>}</span>
      {groups.length > 0 && <MixBar groups={groups} />}
      <span className="sub">{groups.slice(0, 3).map((g) => `${g.n} ${g.label}`).join(" · ")}{groups.length > 3 ? ` · +${groups.length - 3} more` : ""}{(b.more || sampled < b.txCount) && sampled ? ` (first ${sampled})` : ""}</span>
    </>
  );
}

function LatestTxs({ txs, loading, fresh }: { txs: Tx[]; loading: boolean; fresh: Set<string> }) {
  const txt = useAddrText();
  return (
    <Panel icon="arrow" plate="yellow" title="Latest transactions" foot={<Link to="/txs">View all transactions →</Link>}>
      <div className="panel__note">Every account is a smart wallet, so we show what each call actually did.</div>
      {loading ? <SkelRows n={8} /> : (
        <Table rows={txs} rowKey={(t) => t.hash} rowClass={(t) => (fresh.has(t.hash) ? "row--new" : undefined)}
          cols={[
            { key: "h", label: "Transaction", cls: "c-main", render: (t) => <><TxLink hash={t.hash} /><span className="sub">{t.time ? <Ago ms={t.time} /> : `block ${fmtInt(t.height)}`}</span></> },
            { key: "w", label: "What it did", cls: "c-wide", render: (t) => <What category={t.category} text={t.text} sub={<>by {short(txt(t.from))} · {fmtInt(t.gasUsed)} gas</>} /> },
            { key: "s", label: "Result", cls: "c-side", render: (t) => <TxStatus status={t.status} /> },
          ]} />
      )}
    </Panel>
  );
}
