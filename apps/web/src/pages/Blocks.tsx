import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { BlockSummary } from "../lib/api";
import { useApi, useApp, useTitle } from "../lib/state";
import { fmtInt } from "../lib/format";
import { Layout } from "../components/Shell";
import { Addr, Ago, BlockLink, Crumbs, Panel, SkelRows, Table } from "../components/ui";
import { BlockMix } from "./Home";
import { ErrorPanel } from "./NotFound";

const LIMIT = 25;

export function Blocks() {
  useTitle("Blocks");
  const [sp] = useSearchParams();
  const before = sp.get("before");
  const { data, error, loading, reload } = useApi<{ tip: string; blocks: BlockSummary[]; next: string | null }>(`/blocks?limit=${LIMIT}${before ? `&before=${encodeURIComponent(before)}` : ""}`);
  const { subscribe } = useApp();
  const [rows, setRows] = useState<BlockSummary[]>([]);
  const [fresh, setFresh] = useState("");
  useEffect(() => { if (data) setRows(data.blocks); }, [data]);
  useEffect(() => {
    if (before) return;
    return subscribe((ev) => {
      if (ev.type !== "block") return;
      setRows((r) => [ev.block, ...r.filter((x) => x.height !== ev.block.height)].slice(0, LIMIT));
      setFresh(ev.block.height);
    });
  }, [subscribe, before]);
  const top = rows[0] ? Number(rows[0].height) : null;
  const tip = data ? Number(data.tip) : null;
  const newer = before && tip != null ? Number(before) + LIMIT : null;
  return (
    <Layout>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Blocks" }]} />
      <div className="ptitle">
        <h1>Blocks</h1>
        <span className="ptitle__sub">A new block about every 2 seconds, from a single validator. Each row says what its transactions did.</span>
      </div>
      {error ? <ErrorPanel error={error} onRetry={reload} /> : (
        <Panel icon="block" plate="blue" title={before ? `Blocks before #${fmtInt(before)}` : "Latest blocks"} desc={top && !before ? `Live · newest is #${fmtInt(top)}` : undefined}
          acts={<Pager newer={newer != null ? (newer > (tip ?? 0) ? "/blocks" : `/blocks?before=${newer}`) : null} older={data?.next ? `/blocks?before=${data.next}` : null} />}>
          {loading ? <SkelRows n={12} /> : (
            <Table rows={rows} rowKey={(b) => b.height} rowClass={(b) => (b.height === fresh ? "row--new" : undefined)}
              cols={[
                { key: "h", label: "Block", cls: "c-main", render: (b) => <><BlockLink h={b.height} /><span className="sub"><Ago ms={b.time} /></span></> },
                { key: "w", label: "What happened", cls: "c-wide cell-mix", render: (b) => <BlockMix b={b} /> },
                { key: "n", label: "Transactions", num: true, cls: "c-side", render: (b) => (b.more ? "200+" : fmtInt(b.txCount)) },
                { key: "p", label: "Proposer", cls: "c-hide-m", render: (b) => <Addr a={b.proposer} /> },
                { key: "x", label: "Hash", cls: "c-hide-m", render: (b) => <Link to={`/block/${b.height}`} className="mono" style={{ textDecoration: "none", color: "var(--muted-foreground)" }}>{b.hash.slice(0, 8)}…</Link> },
              ]} />
          )}
          <div className="more"><Pager newer={newer != null ? (newer > (tip ?? 0) ? "/blocks" : `/blocks?before=${newer}`) : null} older={data?.next ? `/blocks?before=${data.next}` : null} /></div>
        </Panel>
      )}
    </Layout>
  );
}

export function Pager({ newer, older, newerLabel = "‹ Newer" }: { newer: string | null; older: string | null; newerLabel?: string }) {
  return (
    <span style={{ display: "inline-flex", gap: 8 }}>
      <Link className="navbtn" to={newer ?? "#"} aria-disabled={!newer}>{newerLabel}</Link>
      <Link className="navbtn" to={older ?? "#"} aria-disabled={!older}>Older ›</Link>
    </span>
  );
}
