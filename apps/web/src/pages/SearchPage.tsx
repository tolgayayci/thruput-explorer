import { Link, useSearchParams } from "react-router";
import type { SearchAnswer } from "../lib/api";
import { useApi, useTitle } from "../lib/state";
import { Layout } from "../components/Shell";
import { SearchBox } from "../components/Search";
import { Crumbs, Icon, Loading, Panel } from "../components/ui";
import { ErrorPanel } from "./NotFound";

const TAG: Record<string, [string, string]> = { block: ["tag--block", "Block"], tx: ["tag--tx", "Transaction"], address: ["tag--address", "Address"], contract: ["tag--contract", "Contract"], token: ["tag--token", "Token"], none: ["", "Not found"] };

export function SearchPage() {
  const [sp] = useSearchParams();
  const q = (sp.get("q") ?? "").trim();
  useTitle(q ? `Search “${q.slice(0, 30)}”` : "Search");
  const { data, error, loading, reload } = useApi<SearchAnswer>(q ? `/search?q=${encodeURIComponent(q)}` : null);
  return (
    <Layout>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Search" }]} />
      <div className="ptitle"><h1>Search</h1></div>
      <section className="panel" style={{ padding: "18px 20px" }}><SearchBox key={q} initial={q} autoFocus={!q} /></section>
      {loading && <Loading label="Searching" />}
      {error && <ErrorPanel error={error} onRetry={reload} />}
      {data && (
        <Panel icon="search" plate="yellow" title={<>Results for <span className="mono" style={{ fontSize: 17 }}>{q.length > 40 ? `${q.slice(0, 38)}…` : q}</span></>}
          desc={data.kind ? `${data.kind}: ${data.hint}` : data.hint}>
          {data.results.length === 0 ? (
            <div className="empty"><b>Nothing found</b>Try a block number (1234), a transaction hash, an address in Base58 or Z… StrKey, or a contract name.</div>
          ) : (
            <div>
              {data.results.map((r, i) => {
                const [cls, label] = TAG[r.type] ?? TAG.none!;
                return (
                  <Link key={i} to={r.href} className="sr-row" style={{ padding: "14px 20px" }}>
                    <span className={`tag ${cls}`}>{label}</span>
                    <span><span className="sr-row__t">{r.title}</span><span className="sr-row__s">{r.sub}</span></span>
                    <span className="sr-row__go"><Icon name="arrow" size={16} /></span>
                  </Link>
                );
              })}
            </div>
          )}
        </Panel>
      )}
    </Layout>
  );
}
