import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import type { TxSummary } from "../lib/api";
import { useApi, useApp, useTitle } from "../lib/state";
import { fmtInt } from "../lib/format";
import { Layout } from "../components/Shell";
import { Addr, Ago, BlockLink, Crumbs, Panel, SkelRows, Table, TxLink, TxStatus, What } from "../components/ui";
import { ErrorPanel } from "./NotFound";
import { Pager } from "./Blocks";

type Row = TxSummary & { time?: number | null };

export function Txs() {
  useTitle("Transactions");
  const [sp, setSp] = useSearchParams();
  const before = sp.get("before");
  const hide = sp.get("busy") === "hide";
  const { data, error, loading, reload } = useApi<{ tip: string; txs: Row[]; next: string | null }>(`/txs?${before ? `before=${encodeURIComponent(before)}&` : ""}${hide ? "busy=hide" : ""}`);
  const { subscribe } = useApp();
  const [rows, setRows] = useState<Row[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => { if (data) setRows(data.txs); }, [data]);
  useEffect(() => {
    if (before) return;
    return subscribe((ev) => {
      if (ev.type !== "block" || !ev.txs.length) return;
      if (hide && ev.block.more) return;
      const add = ev.txs.map((t) => ({ ...t, time: t.time ?? ev.block.time })).reverse();
      setRows((r) => [...add, ...r.filter((x) => !add.some((a) => a.hash === x.hash))].slice(0, 25));
      setFresh(new Set(add.map((t) => t.hash)));
    });
  }, [subscribe, before, hide]);
  const q = (b: string | null) => { const p = new URLSearchParams(); if (b) p.set("before", b); if (hide) p.set("busy", "hide"); const s = p.toString(); return `/txs${s ? `?${s}` : ""}`; };
  return (
    <Layout>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Transactions" }]} />
      <div className="ptitle">
        <h1>Transactions</h1>
        <span className="ptitle__sub">Newest first. Every account is a smart wallet; each row shows the call inside it, decoded with the contract's spec.</span>
      </div>
      {error ? <ErrorPanel error={error} onRetry={reload} /> : (
        <Panel icon="arrow" plate="yellow" title={before ? `Before block #${fmtInt(before)}` : "Latest transactions"}
          acts={<>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
              <input type="checkbox" checked={hide} onChange={(e) => { const p = new URLSearchParams(sp); if (e.target.checked) p.set("busy", "hide"); else p.delete("busy"); setSp(p); }} />
              Hide load tests
            </label>
          </>}>
          {loading ? <SkelRows n={12} /> : (
            <Table rows={rows} rowKey={(t) => t.hash} rowClass={(t) => (fresh.has(t.hash) ? "row--new" : undefined)}
              empty={<><b>No transactions</b>Nothing in the blocks scanned.</>}
              cols={[
                { key: "h", label: "Transaction", cls: "c-main", render: (t) => <><TxLink hash={t.hash} /><span className="sub">{t.time ? <Ago ms={t.time} /> : ""}</span></> },
                { key: "w", label: "What it did", cls: "c-wide", render: (t) => <What category={t.category} text={t.text} /> },
                { key: "b", label: "Block", render: (t) => <BlockLink h={t.height} /> },
                { key: "f", label: "From", render: (t) => <Addr a={t.from} /> },
                { key: "g", label: "Gas used", num: true, render: (t) => fmtInt(t.gasUsed) },
                { key: "s", label: "Result", cls: "c-side", render: (t) => <TxStatus status={t.status} /> },
              ]} />
          )}
          <div className="more">
            <Pager newer={before ? q(null) : null} older={data?.next ? q(data.next) : null} newerLabel="‹ Latest" />
          </div>
        </Panel>
      )}
    </Layout>
  );
}
