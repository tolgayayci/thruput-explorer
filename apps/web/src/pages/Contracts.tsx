import { Link } from "react-router";
import { Kontur as K } from "@tx/kontur";
import type { SeenContract } from "../lib/api";
import { useApi, useTitle } from "../lib/state";
import { fmtInt, short } from "../lib/format";
import { Layout } from "../components/Shell";
import { BlockLink, Crumbs, Panel, SkelRows, Table, useAddrText } from "../components/ui";
import { ErrorPanel } from "./NotFound";

export function Contracts() {
  useTitle("Contracts");
  const txt = useAddrText();
  const { data, error, loading, reload } = useApi<{ contracts: SeenContract[]; window: { blocks: number; from: string | null; to: string | null } }>("/contracts");
  const total = data?.contracts.reduce((a, c) => a + c.calls, 0) ?? 0;
  return (
    <Layout>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Contracts" }]} />
      <div className="ptitle">
        <h1>Contracts</h1>
        <span className="ptitle__sub">Contracts called recently, ranked by calls. Names and methods come from each contract's own spec.</span>
      </div>
      {error ? <ErrorPanel error={error} onRetry={reload} /> : (
        <Panel icon="contract" plate="coral" title="Active contracts"
          desc={data?.window.from ? <>Seen in blocks <BlockLink h={data.window.from} className="mono" />–<BlockLink h={data.window.to!} className="mono" /> ({fmtInt(data.window.blocks)} blocks, sampled)</> : undefined}>
          {loading ? <SkelRows n={6} /> : (
            <Table rows={data?.contracts ?? []} rowKey={(c) => c.address}
              empty={<><b>No contract calls yet</b>Recent blocks only moved tokens or were empty. This list fills as blocks arrive.</>}
              cols={[
                { key: "n", label: "Contract", cls: "c-main", render: (c) => (
                  <Link to={`/address/${c.address}`} className="idn" style={{ textDecoration: "none" }}>
                    <K.Identicon value={c.address} size={28} />
                    <span><b style={{ display: "block", color: "var(--foreground)" }}>{c.name ?? "Unnamed contract"}</b><span className="sub mono">{short(txt(c.address))}</span></span>
                  </Link>
                ) },
                { key: "m", label: "Methods called", cls: "c-wide", render: (c) => (
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{Object.entries(c.methods).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m, n]) => <span key={m} className="boxed">{m}() · {fmtInt(n)}</span>)}</span>
                ) },
                { key: "c", label: "Calls", num: true, cls: "c-side", render: (c) => <>{fmtInt(c.calls)}<span className="sub">{total ? `${((c.calls / total) * 100).toFixed(0)}%` : ""}</span></> },
                { key: "l", label: "Last call", num: true, render: (c) => <BlockLink h={c.lastHeight} /> },
              ]} />
          )}
          <div className="panel__foot" style={{ color: "var(--muted-foreground)" }}>The RPC has no list of all deployed contracts, so this page shows the ones in use. Any contract address can still be opened directly or searched.</div>
        </Panel>
      )}
    </Layout>
  );
}
