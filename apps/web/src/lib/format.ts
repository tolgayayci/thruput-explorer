// Number, hash and time formatting shared by every page.

export const fmtInt = (v: number | string | bigint | null | undefined) => {
  if (v == null || v === "") return "–";
  try { return BigInt(v).toLocaleString("en-US"); } catch { return String(v); }
};

/** Head…tail, the way hashes are shortened everywhere in the explorer. */
export const short = (v: string | null | undefined, head = 6, tail = 4) =>
  !v ? "" : v.length <= head + tail + 1 ? v : `${v.slice(0, head)}…${v.slice(-tail)}`;

export function ago(ms: number | null | undefined, now = Date.now()) {
  if (ms == null) return "";
  if (ms < 1e12) return "genesis";
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return s <= 1 ? "1 sec ago" : `${s} secs ago`;
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? "1 min ago" : `${m} mins ago`;
  const h = Math.round(m / 60);
  if (h < 48) return h === 1 ? "1 hour ago" : `${h} hours ago`;
  const d = Math.round(h / 24);
  return `${d.toLocaleString("en-US")} days ago`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Dec 12, 2026 15:26:59.722 UTC" */
export function utc(ms: number | null | undefined, withMs = true) {
  if (ms == null) return "";
  if (ms < 1e12) return "no timestamp (genesis block)";
  const d = new Date(ms);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}${withMs ? `.${p(d.getUTCMilliseconds(), 3)}` : ""} UTC`;
}
export const hhmm = (ms: number) => { const d = new Date(ms); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };

export function duration(sec: number) {
  if (sec < 90) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  if (m < 120) return `${m} min`;
  return `${(m / 60).toFixed(1)} h`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Base units → decimal string, without float rounding. */
export function units(raw: string | bigint, decimals: number) {
  let v = BigInt(raw);
  const neg = v < 0n;
  if (neg) v = -v;
  const base = 10n ** BigInt(decimals);
  const whole = (v / base).toLocaleString("en-US");
  const frac = (v % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}
