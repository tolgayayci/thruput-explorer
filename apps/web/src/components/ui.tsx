// Small building blocks shared by every page. Colors and icons come from the data (category,
// address identicon, spec names), never from a list of known contracts.
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Kontur as K, type IconName } from "@tx/kontur";
import type { Category, MixGroup } from "../lib/api";
import { ago, short, fmtInt, utc } from "../lib/format";
import { useApp, useNow } from "../lib/state";
import { toStrkey } from "../lib/strkey";

export const Icon = ({ name, size = 16 }: { name: IconName; size?: number }) => <K.Icon name={name} size={size} />;

type Plate = "blue" | "mint" | "yellow" | "coral" | "white";
export const Sic = ({ icon, plate = "blue", size = 18 }: { icon: IconName; plate?: Plate; size?: number }) => (
  <span className={`sic sic--${plate}`} aria-hidden="true"><Icon name={icon} size={size} /></span>
);

export function Panel(p: { icon?: IconName; plate?: Plate; title?: ReactNode; desc?: ReactNode; acts?: ReactNode; children?: ReactNode; foot?: ReactNode; className?: string; id?: string; label?: string }) {
  return (
    <section className={`panel ${p.className ?? ""}`} id={p.id} aria-label={p.label ?? (typeof p.title === "string" ? p.title : undefined)}>
      {(p.title || p.acts) && (
        <header className="panel__head">
          {p.icon && <Sic icon={p.icon} plate={p.plate} />}
          <div>
            {p.title && <h2>{p.title}</h2>}
            {p.desc && <p>{p.desc}</p>}
          </div>
          {p.acts && <div className="panel__acts">{p.acts}</div>}
        </header>
      )}
      {p.children}
      {p.foot && <footer className="panel__foot">{p.foot}</footer>}
    </section>
  );
}

export function Copy({ value, label = "value" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 1400); return () => clearTimeout(t); }, [done]);
  return (
    <button type="button" className={`copy ${done ? "copy--done" : ""}`} aria-label={done ? "Copied" : `Copy ${label}`} title={done ? "Copied" : `Copy ${label}`}
      onClick={() => { navigator.clipboard?.writeText(value).catch(() => {}); setDone(true); }}>
      <Icon name={done ? "check" : "copy"} size={14} />
    </button>
  );
}

/** The address in the user's chosen format (Base58 or Z… StrKey). */
export function useAddrText() {
  const { fmt } = useApp();
  return (a: string) => (fmt === "strkey" ? toStrkey(a) ?? a : a);
}

/** An address link; `name` (from the contract spec) is shown instead of the hash when known. */
export function Addr({ a, name, full, link = true, head, tail, ident, className }: { a: string | null | undefined; name?: string | null; full?: boolean; link?: boolean; head?: number; tail?: number; ident?: boolean; className?: string }) {
  const txt = useAddrText();
  if (!a) return <span className="muted">–</span>;
  const shown = txt(a);
  const strk = shown !== a;
  const body = name ? <span className="named">{name}</span> : <span className={`addr ${full ? "addr--full" : ""}`}>{full ? shown : short(shown, head ?? (strk ? 5 : 6), tail ?? 4)}</span>;
  const inner = ident ? <span className="idn"><K.Identicon value={a} size={20} />{body}</span> : body;
  return link
    ? <Link to={`/address/${a}`} className={`addr ${full ? "addr--full" : ""} ${className ?? ""}`} title={name ? `${name} · ${shown}` : shown}>{inner}</Link>
    : <span className={className} title={shown}>{inner}</span>;
}

export function FullAddr({ a, name }: { a: string; name?: string | null }) {
  const txt = useAddrText();
  const shown = txt(a);
  return (
    <span className="full">
      {name && <Link to={`/address/${a}`} className="named" style={{ fontFamily: "var(--font-sans)" }}>{name}</Link>}
      <Link to={`/address/${a}`}>{shown}</Link>
      <Copy value={shown} label="address" />
    </span>
  );
}

export const TxLink = ({ hash, head = 6, tail = 4 }: { hash: string; head?: number; tail?: number }) => (
  <Link to={`/tx/${hash}`} className="h" title={hash}>{short(hash, head, tail)}</Link>
);
export const BlockLink = ({ h, className = "h" }: { h: string | number; className?: string }) => (
  <Link to={`/block/${h}`} className={className}>{fmtInt(h)}</Link>
);

export function Ago({ ms, abs }: { ms: number | null | undefined; abs?: boolean }) {
  const now = useNow();
  if (ms == null) return null;
  return <time dateTime={new Date(ms).toISOString()} title={utc(ms)}>{abs ? utc(ms) : ago(ms, now)}</time>;
}

// Kind marks: one color per category; glyph by category. Calls of different contracts get a
// stable shade from their key, so two contracts in one block are told apart without a lookup table.
const GLYPH: Record<Category, string> = { call: "ƒ", transfer: "⇄", deploy: "+", failed: "×", other: "•" };
export function Chip({ category, size }: { category: Category; size?: "sm" }) {
  return <span className={`chip chip--${category} ${size === "sm" ? "chip--sm" : ""}`} aria-hidden="true">{GLYPH[category] ?? "•"}</span>;
}

const SHADES = ["bg-call", "bg-call-2", "bg-call-3", "bg-call-4"];
export function groupClass(g: Pick<MixGroup, "key" | "category">) {
  if (g.category !== "call") return `bg-${g.category}`;
  const name = g.key.replace(/^call:/, "").split(".")[0] ?? "";
  let x = 0;
  for (const ch of name) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return SHADES[x % SHADES.length]!;
}

export function MixBar({ groups, total }: { groups: MixGroup[]; total?: number }) {
  const sum = groups.reduce((a, g) => a + g.n, 0) || 1;
  return (
    <div className="mixbar" role="img" aria-label={groups.map((g) => `${g.n} ${g.label}`).join(", ") + (total && total > sum ? ` (first ${sum} of ${total})` : "")}>
      {groups.map((g) => <span key={g.key} className={groupClass(g)} style={{ flex: g.n }} title={`${g.n} × ${g.label}`} />)}
    </div>
  );
}

export function TxStatus({ status }: { status: "success" | "failed" | string }) {
  return status === "failed" ? <K.Status state="failed" size="sm">Reverted</K.Status> : <K.Status state="success" size="sm">Success</K.Status>;
}

export interface Col<T> { key: string; label: ReactNode; render: (r: T, i: number) => ReactNode; num?: boolean; cls?: string; mlabel?: string }
/** Data table; under 720px each row becomes a card (cells labelled from `mlabel`/`label`). */
export function Table<T>({ cols, rows, rowKey, rowClass, empty }: { cols: Col<T>[]; rows: T[]; rowKey: (r: T, i: number) => string; rowClass?: (r: T) => string | undefined; empty?: ReactNode }) {
  if (!rows.length) return <div className="empty">{empty ?? "Nothing here yet."}</div>;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr>{cols.map((c) => <th key={c.key} scope="col" className={c.num ? "num" : undefined}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)} className={rowClass?.(r)}>
              {cols.map((c) => <td key={c.key} className={`${c.num ? "num" : ""} ${c.cls ?? ""}`} data-label={c.mlabel ?? (typeof c.label === "string" ? c.label : undefined)}>{c.render(r, i)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function KV({ rows }: { rows: ({ k: ReactNode; v: ReactNode; sep?: boolean } | null | false)[] }) {
  return (
    <dl className="kv">
      {rows.filter(Boolean).map((r, i) => r && (
        <div key={i} className={`kv__row ${r.sep ? "kv__row--sep" : ""}`}><dt>{r.k}</dt><dd>{r.v}</dd></div>
      ))}
    </dl>
  );
}

export function Crumbs({ items }: { items: { label: ReactNode; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="knt-crumbs crumbs-row">
      <ol>
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i}>
              {last || !it.to ? <span aria-current={last ? "page" : undefined} className="knt-crumbs__current">{it.label}</span> : <Link to={it.to}>{it.label}</Link>}
              {!last && <K.Icon name="chevron-right" size={14} className="knt-crumbs__sep" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return <div className="loading"><K.Spinner label={label} /></div>;
}

export function SkelRows({ n = 6 }: { n?: number }) {
  return (
    <div style={{ padding: "16px 20px", display: "grid", gap: 18 }} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <span key={i} className="skel" style={{ width: `${70 + ((i * 37) % 30)}%` }} />)}
    </div>
  );
}

export function What({ category, text, sub }: { category: Category; text: string; sub?: ReactNode }) {
  return (
    <div className="what">
      <Chip category={category} />
      <div><b title={text}>{text}</b>{sub && <span className="sub">{sub}</span>}</div>
    </div>
  );
}

export const gasPct = (used: string, limit: string) => {
  const u = Number(used), l = Number(limit);
  if (!l) return "";
  const p = (u / l) * 100;
  return p < 0.01 ? "<0.01%" : `${p < 1 ? p.toFixed(2) : p.toFixed(1)}%`;
};
