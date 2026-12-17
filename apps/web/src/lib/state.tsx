// App-wide state: node status, the live block stream, and the address format preference.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { api, ApiError, type BlockSummary, type Status, type TxSummary } from "./api";

export type LiveEvent =
  | { type: "block"; block: BlockSummary; txs: (TxSummary & { time?: number })[] }
  | { type: "reset" }
  | { type: "starting" };

type Fmt = "base58" | "strkey";

interface AppState {
  status: Status | null;
  statusError: ApiError | null;
  connected: boolean;
  tip: { height: string; time: number } | null;
  fmt: Fmt;
  setFmt: (f: Fmt) => void;
  subscribe: (fn: (e: LiveEvent) => void) => () => void;
  refreshStatus: () => void;
}

const Ctx = createContext<AppState | null>(null);

// "x secs ago" ticks from one shared clock, corrected for server skew. Only components that
// show relative times subscribe, so the rest of the page does not re-render every second.
const clock = { skew: 0, now: Date.now(), subs: new Set<() => void>(), timer: 0 as unknown as ReturnType<typeof setInterval> | 0 };
function clockSub(fn: () => void) {
  clock.subs.add(fn);
  if (!clock.timer) clock.timer = setInterval(() => { clock.now = Date.now() + clock.skew; for (const f of clock.subs) f(); }, 1000);
  return () => { clock.subs.delete(fn); if (!clock.subs.size && clock.timer) { clearInterval(clock.timer); clock.timer = 0; } };
}
export function useNow() {
  return useSyncExternalStore(clockSub, () => clock.now);
}
export const serverNow = () => Date.now() + clock.skew;

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [statusError, setStatusError] = useState<ApiError | null>(null);
  const [connected, setConnected] = useState(false);
  const [tip, setTip] = useState<{ height: string; time: number } | null>(null);
  const [fmt, setFmtState] = useState<Fmt>(() => (localStorage.getItem("tx.fmt") === "strkey" ? "strkey" : "base58"));
  const subs = useRef(new Set<(e: LiveEvent) => void>());

  const refreshStatus = useCallback(() => {
    api<Status>("/status").then((s) => {
      clock.skew = s.now - Date.now();
      setStatus(s);
      setStatusError(null);
      if (s.tip?.time) setTip((t) => (t && BigInt(t.height) >= BigInt(s.tip!.height) ? t : { height: s.tip!.height, time: s.tip!.time }));
    }, (e) => { if (e instanceof ApiError) setStatusError(e); });
  }, []);

  useEffect(() => {
    refreshStatus();
    const t = setInterval(refreshStatus, 15_000);
    return () => clearInterval(t);
  }, [refreshStatus]);

  // While the server is still starting, check again every 2 s instead of every 15 s.
  useEffect(() => {
    if (statusError?.kind !== "starting") return;
    const t = setTimeout(refreshStatus, 2000);
    return () => clearTimeout(t);
  }, [statusError, refreshStatus]);

  useEffect(() => {
    let es: EventSource | null = null;
    let closed = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const open = () => {
      if (closed) return;
      es = new EventSource("/api/live");
      es.onopen = () => setConnected(true);
      es.onerror = () => {
        setConnected(false);
        // The browser retries on its own unless the stream was closed for good.
        if (es && es.readyState === EventSource.CLOSED) { es = null; retry = setTimeout(open, 5000); }
      };
      es.onmessage = (m) => {
        let ev: LiveEvent;
        try { ev = JSON.parse(m.data); } catch { return; }
        if (ev.type === "block") setTip({ height: ev.block.height, time: ev.block.time });
        if (ev.type === "reset") refreshStatus();
        for (const fn of subs.current) fn(ev);
      };
    };
    open();
    const onVis = () => { if (document.visibilityState === "visible") refreshStatus(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { closed = true; es?.close(); if (retry) clearTimeout(retry); document.removeEventListener("visibilitychange", onVis); };
  }, [refreshStatus]);

  const subscribe = useCallback((fn: (e: LiveEvent) => void) => {
    subs.current.add(fn);
    return () => { subs.current.delete(fn); };
  }, []);

  const setFmt = useCallback((f: Fmt) => { setFmtState(f); localStorage.setItem("tx.fmt", f); }, []);

  const value = useMemo(() => ({ status, statusError, connected, tip, fmt, setFmt, subscribe, refreshStatus }), [status, statusError, connected, tip, fmt, setFmt, subscribe, refreshStatus]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const c = useContext(Ctx);
  if (!c) throw new Error("AppProvider missing");
  return c;
}

/** Fetch an API path; refetches when the path changes. `reload` re-runs it without a spinner. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!path);
  const [n, setN] = useState(0);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!path) { setLoading(false); return; }
    const ac = new AbortController();
    const fresh = last.current !== path;
    last.current = path;
    if (fresh) { setLoading(true); setData(null); setError(null); }
    api<T>(path, ac.signal).then((d) => { setData(d); setError(null); setLoading(false); }, (e) => {
      if (e?.name === "AbortError") return;
      setError(e instanceof ApiError ? e : new ApiError(0, { error: String(e?.message ?? e) }));
      setLoading(false);
    });
    return () => ac.abort();
  }, [path, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  // The server answers "starting" for a few seconds after launch: keep asking, then show the page by itself.
  useEffect(() => {
    if (error?.kind !== "starting") return;
    const t = setTimeout(reload, 2000);
    return () => clearTimeout(t);
  }, [error, reload]);
  return { data, error, loading, reload, setData };
}

export function useTitle(t: string) {
  useEffect(() => { document.title = t ? `${t} · ThruputScan` : "ThruputScan"; }, [t]);
}
