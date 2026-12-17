// Search box with a suggestion panel: says what the input looks like (height, hash, StrKey, name…)
// and lists where it leads. Enter opens the highlighted result.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";
import { api, type SearchAnswer } from "../lib/api";
import { Icon } from "./ui";

const TAG: Record<string, { cls: string; label: string }> = {
  block: { cls: "tag--block", label: "Block" },
  tx: { cls: "tag--tx", label: "Transaction" },
  address: { cls: "tag--address", label: "Address" },
  contract: { cls: "tag--contract", label: "Contract" },
  token: { cls: "tag--token", label: "Token" },
  none: { cls: "", label: "Not found" },
};

const mq = typeof window !== "undefined" ? window.matchMedia("(max-width: 720px)") : null;
const useNarrow = () => useSyncExternalStore((f) => { mq?.addEventListener("change", f); return () => mq?.removeEventListener("change", f); }, () => !!mq?.matches);

export function SearchBox({ size = "lg", autoFocus, initial = "", slash = false }: { size?: "lg" | "sm"; autoFocus?: boolean; initial?: string; slash?: boolean }) {
  const [q, setQ] = useState(initial);
  const [ans, setAns] = useState<SearchAnswer | null>(null);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(-1);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const inp = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const narrow = useNarrow();

  useEffect(() => {
    const v = q.trim();
    if (!v) { setAns(null); setBusy(false); return; }
    setBusy(true);
    const ac = new AbortController();
    const t = setTimeout(() => {
      api<SearchAnswer>(`/search?q=${encodeURIComponent(v)}`, ac.signal).then((a) => { setAns(a); setSel(a.results.length && a.results[0]!.type !== "none" ? 0 : -1); setBusy(false); }, () => setBusy(false));
    }, 160);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q]);

  // "/" focuses the search from anywhere, like most explorers.
  useEffect(() => {
    if (!slash) return;
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); inp.current?.focus(); }
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [slash]);

  useEffect(() => {
    const on = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", on);
    return () => document.removeEventListener("mousedown", on);
  }, []);

  const results = ans?.q === q.trim() ? ans.results : ans?.results ?? [];
  const go = (href: string) => { setOpen(false); setQ(""); inp.current?.blur(); nav(href); };
  const submit = () => {
    const v = q.trim();
    if (!v) return;
    const r = sel >= 0 ? results[sel] : results.find((x) => x.type !== "none");
    if (r && ans?.q === v) go(r.href);
    else go(`/search?q=${encodeURIComponent(v)}`);
  };

  const showPanel = open && q.trim().length > 0 && (ans || busy);
  return (
    <div className={`sbox ${size === "sm" ? "sbox--sm" : ""}`} ref={box}>
      <form className="sbox__row" role="search" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="sbox__field">
          <Icon name="search" size={size === "sm" ? 16 : 18} />
          <span className="sr">Search</span>
          <input
            ref={inp}
            value={q}
            autoFocus={autoFocus}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setSel((s) => Math.min(results.length - 1, s + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(-1, s - 1)); }
              else if (e.key === "Escape") { setOpen(false); }
            }}
            placeholder={size === "sm" ? (narrow ? "Block, hash, address or name" : "Search") : narrow ? "Block, tx or address" : "Block number, transaction hash, address (Base58 or Z…) or contract name"}
            autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="search"
            role="combobox" aria-expanded={!!showPanel} aria-controls={`${id}-list`} aria-autocomplete="list"
            aria-activedescendant={sel >= 0 ? `${id}-${sel}` : undefined}
          />
          {slash && <span className="sbox__kbd" aria-hidden="true">/</span>}
        </label>
        {size === "lg" && <button type="submit" className="sbox__go">Search</button>}
      </form>
      {showPanel && (
        <div className="sugg" id={`${id}-list`} role="listbox">
          {ans && ans.kind && (
            <div className={`sugg-h sugg-h--${ans.tone}`}><b>{ans.kind}</b><span>{ans.hint}</span></div>
          )}
          {!ans && busy && <div className="sugg-empty">Looking it up…</div>}
          {ans && !ans.kind && !results.length && <div className="sugg-empty">Type a block number, a transaction hash, an address or a contract name.</div>}
          {results.map((r, i) => {
            const t = TAG[r.type] ?? TAG.none!;
            return (
              <a key={r.href + i} id={`${id}-${i}`} role="option" aria-selected={i === sel} href={r.href}
                className={`sr-row ${i === sel ? "sr-row--on" : ""}`}
                onMouseEnter={() => setSel(i)}
                onClick={(e) => { e.preventDefault(); go(r.href); }}>
                <span className={`tag ${t.cls}`}>{t.label}</span>
                <span><span className="sr-row__t">{r.title}</span><span className="sr-row__s">{r.sub}</span></span>
                <span className="sr-row__go"><Icon name="arrow" size={16} /></span>
              </a>
            );
          })}
          {results.length > 0 && <div className="sugg-foot">↑ ↓ to choose · Enter to open · Esc to close</div>}
        </div>
      )}
    </div>
  );
}
