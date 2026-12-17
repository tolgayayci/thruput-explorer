// Dark-bar code box with a copy button; JSON is pretty-printed and lightly highlighted.
import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "./ui";

function highlight(json: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(json))) {
    if (m.index > last) out.push(json.slice(last, m.index));
    if (m[1]) { out.push(<span key={k++} className={m[2] ? "j-k" : "j-s"}>{m[1]}</span>); if (m[2]) out.push(m[2]); }
    else if (m[3]) out.push(<span key={k++} className="j-b">{m[3]}</span>);
    else if (m[4]) out.push(<span key={k++} className="j-n">{m[4]}</span>);
    last = re.lastIndex;
  }
  if (last < json.length) out.push(json.slice(last));
  return out;
}

export function CodeBox({ value, text, lang, wrap }: { value?: unknown; text?: string; lang: string; wrap?: boolean }) {
  const [done, setDone] = useState(false);
  const src = useMemo(() => text ?? JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2) ?? "null", [value, text]);
  const body = useMemo(() => (lang === "json" && src.length < 200_000 ? highlight(src) : src), [src, lang]);
  return (
    <figure className="codebox">
      <figcaption className="codebox__bar">
        <span>{lang}</span>
        <button type="button" onClick={() => { navigator.clipboard?.writeText(src).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1400); }}>
          <Icon name={done ? "check" : "copy"} size={14} />{done ? "Copied" : "Copy"}
        </button>
      </figcaption>
      <pre className={wrap ? "wrap-any" : undefined}><code>{body}</code></pre>
    </figure>
  );
}
