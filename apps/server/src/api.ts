// JSON API for the web app. Every handler returns plain JSON; errors carry a short reason.
import { hashFromBase58, toBase58, parseAddress } from "@thruputchain/client";
import type { Chain } from "./rpc.ts";
import type { Follower } from "./follower.ts";
import { networkName, publicRpc, type Config } from "./config.ts";
import { blockSummary, header, blockTxPage, txCount, blockMix, addressInfo, addressTxs, incomingTransfers, events, normAddress, strkey, firstPage, bytes32 } from "./chain.ts";
import { txDetail, summaryOf, txStatus } from "./tx.ts";
import { contractInfo, NATIVE_TOKEN } from "./specs.ts";

export class HttpError extends Error {
  status: number;
  kind: string;
  extra: Record<string, unknown>;
  constructor(status: number, kind: string, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.kind = kind;
    this.extra = extra;
  }
}

const HEIGHT = /^\d{1,19}$/;
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const CURSOR = /^0x([0-9a-f]{2}){1,256}$/;

function cursorOf(u: URL) {
  const c = u.searchParams.get("cursor");
  if (c == null || c === "") return null;
  if (!CURSOR.test(c)) throw new HttpError(400, "bad-cursor", "This page link has expired. Start from the first page.");
  return c;
}

export type Ctx = { cfg: Config; chain: Chain; follower: Follower };

/** Attach the block time to rows that carry a height; headers are cached, so this is cheap. */
async function timed<T extends { height: string }>(ctx: Ctx, rows: T[]): Promise<(T & { time: number | null })[]> {
  const hs = [...new Set(rows.map((r) => r.height))];
  const times = new Map(await Promise.all(hs.map(async (h) => [h, (await header(ctx.chain, BigInt(h)).catch(() => null))?.time ?? null] as const)));
  return rows.map((r) => ({ ...r, time: times.get(r.height) ?? null }));
}
async function timedList<K extends string, T extends { height: string }>(ctx: Ctx, page: ({ [k in K]: T[] } & { next: string | null }) | null, key: K) {
  if (!page) return page;
  return { ...page, [key]: await timed(ctx, page[key]) };
}

export function status(ctx: Ctx) {
  const f = ctx.follower;
  const last = f.blocks[f.blocks.length - 1];
  return {
    network: networkName(ctx.cfg, f.networkHash),
    rpc: publicRpc(ctx.cfg.rpcUrl),
    networkHash: f.networkHash,
    genesis: f.genesis,
    genesisTime: f.genesisTime,
    version: f.version,
    tip: last ? { height: last.height, hash: last.hash, time: last.time } : f.tip ? { height: f.tip.toString(), hash: null, time: null } : null,
    ready: f.ready,
    error: f.error,
    stats: f.stats(),
    bursts: f.bursts().slice(-3),
    limits: f.limits,
    nativeToken: NATIVE_TOKEN,
    now: Date.now(),
  };
}

export async function home(ctx: Ctx) {
  const f = ctx.follower;
  const blocks = f.blocks.slice(-10).reverse();
  // Right after start the backfilled blocks are not decoded yet: decode them once, here.
  await Promise.all(blocks.map(async (b: any) => {
    if (b.mix || (!b.txCount && !b.more)) return;
    const mix = await blockMix(ctx.chain, BigInt(b.height), 12).catch(() => null);
    if (mix) b.mix = { groups: mix.groups, sampled: mix.sampled };
  }));
  return {
    status: status(ctx),
    blocks: blocks.map((b: any) => ({ ...b, mix: b.mix ?? null })),
    txs: f.latestTxs.slice(0, 12),
    activity: f.blocks.map((b) => [Number(b.height), b.txCount, b.more ? 1 : 0, b.time]),
  };
}

export async function blocks(ctx: Ctx, u: URL) {
  const tip = ctx.follower.tip || (await ctx.chain.client.getChainTip()).blockHeight;
  const beforeQ = u.searchParams.get("before");
  if (beforeQ != null && !HEIGHT.test(beforeQ)) throw new HttpError(400, "bad-height", "Not a block height.");
  const before = beforeQ ? BigInt(beforeQ) : tip + 1n;
  const limit = Math.min(50, Math.max(5, Number(u.searchParams.get("limit") ?? 25) || 25));
  const hs: bigint[] = [];
  for (let h = before - 1n; h >= 1n && hs.length < limit; h--) hs.push(h);
  const rows = await Promise.all(hs.map(async (h) => {
    const b = await blockSummary(ctx.chain, h).catch(() => null);
    if (!b) return null;
    const exact = ctx.follower.exact.get(b.height);
    const mix = await blockMix(ctx.chain, h, 8).catch(() => null);
    return { ...b, ...(exact != null ? { txCount: exact, more: false } : {}), mix: mix ? { groups: mix.groups, sampled: mix.sampled } : null };
  }));
  return { tip: tip.toString(), blocks: rows.filter(Boolean), next: hs.length ? (hs[hs.length - 1]!).toString() : null };
}

export async function block(ctx: Ctx, h: string, u: URL) {
  if (!HEIGHT.test(h)) throw new HttpError(400, "bad-height", "Not a block height.");
  const height = BigInt(h);
  const tip = ctx.follower.tip || (await ctx.chain.client.getChainTip()).blockHeight;
  if (height > tip) throw new HttpError(404, "future-block", "This block has not been produced yet.", { tip: tip.toString(), height: h });
  const hd = await header(ctx.chain, height);
  if (!hd) throw new HttpError(404, "no-block", height === 0n ? "Genesis has no block record on this RPC." : "The RPC has no record of this block.", { tip: tip.toString(), height: h });
  const cursor = cursorOf(u);
  const page = await blockTxPage(ctx.chain, height, cursor, 50);
  const first = await firstPage(ctx.chain, height);
  const exact = ctx.follower.exact.get(hd.height) ?? (first.next ? null : first.hashes.length);
  const txs = await Promise.all(page.hashes.map(async (x) => {
    const d = await txDetail(ctx.chain, x).catch(() => null);
    return { ...(d ? summaryOf(d) : { hash: x, height: h, text: "Could not be decoded right now", category: "other", status: "success" }), time: hd.time };
  }));
  const mix = await blockMix(ctx.chain, height, 60).catch(() => null);
  return {
    block: hd,
    tip: tip.toString(),
    txCount: exact,
    countPending: exact == null,
    mix: mix ? { groups: mix.groups, sampled: mix.sampled, total: mix.total, more: mix.more } : null,
    txs,
    next: page.next,
    index: { oldest: page.oldest, latest: page.latest },
  };
}

export async function blockCount(ctx: Ctx, h: string) {
  if (!HEIGHT.test(h)) throw new HttpError(400, "bad-height", "Not a block height.");
  return { height: h, txCount: await txCount(ctx.chain, BigInt(h)) };
}

export async function latestTxs(ctx: Ctx, u: URL) {
  const tip = ctx.follower.tip || (await ctx.chain.client.getChainTip()).blockHeight;
  const beforeQ = u.searchParams.get("before");
  if (beforeQ != null && !HEIGHT.test(beforeQ)) throw new HttpError(400, "bad-height", "Not a block height.");
  let h = beforeQ ? BigInt(beforeQ) - 1n : tip;
  const hide = u.searchParams.get("busy") === "hide";
  const want = 25;
  const hashes: { hash: string; height: string }[] = [];
  let scanned = 0;
  // Walk back block by block. Busy blocks contribute their first page only, so one burst
  // does not fill every page; "hide" skips them entirely.
  while (hashes.length < want && h >= 1n && scanned < 400) {
    const batch: bigint[] = [];
    for (let i = 0; i < 20 && h >= 1n; i++, h--) batch.push(h);
    scanned += batch.length;
    const pages = await Promise.all(batch.map((x) => firstPage(ctx.chain, x).then((p) => ({ x, p })).catch(() => null)));
    for (const r of pages) {
      if (!r) continue;
      if (hide && r.p.next) continue;
      for (const hash of r.p.hashes) if (hashes.length < want) hashes.push({ hash, height: r.x.toString() });
    }
  }
  const txs = await Promise.all(hashes.map(async (r) => {
    const d = await txDetail(ctx.chain, r.hash).catch(() => null);
    return d ? summaryOf(d) : { hash: r.hash, height: r.height, text: "Could not be decoded right now", category: "other", status: "success" };
  }));
  const rows = await timed(ctx, txs as { height: string }[]);
  const lastH = hashes.length ? hashes[hashes.length - 1]!.height : null;
  return { tip: tip.toString(), txs: rows, next: lastH && BigInt(lastH) > 1n ? lastH : null };
}

export async function tx(ctx: Ctx, hash: string) {
  if (!B58.test(hash)) throw new HttpError(400, "bad-hash", "Not a transaction hash.");
  try { hashFromBase58(hash); } catch { throw new HttpError(400, "bad-hash", "Not a transaction hash."); }
  const d = await txDetail(ctx.chain, hash);
  if (!d) {
    const st: any = await txStatus(ctx.chain, hash).catch(() => ({ status: "unknown" }));
    throw new HttpError(404, "no-tx", "No transaction with this hash.", { txStatus: st, tip: ctx.follower.tip.toString() });
  }
  const [hd, tipH] = [await header(ctx.chain, BigInt(d.height)).catch(() => null), ctx.follower.tip];
  const page = await firstPage(ctx.chain, BigInt(d.height)).catch(() => null);
  const exact = ctx.follower.exact.get(d.height) ?? (page && !page.next ? page.hashes.length : null);
  return { tx: d, block: hd, tip: tipH.toString(), blockTxCount: exact, blockBusy: !!page?.next };
}

export async function address(ctx: Ctx, raw: string) {
  const addr = normAddress(raw);
  if (!addr) {
    const kind = /^Z/.test(raw) ? "bad-strkey" : /^0x/i.test(raw) ? "hex-address" : "bad-address";
    throw new HttpError(404, kind, "This is not a valid address.", { input: raw.slice(0, 80) });
  }
  const info = await addressInfo(ctx.chain, addr);
  const [sent, incoming, evs] = await Promise.all([
    info.kind === "account" ? addressTxs(ctx.chain, addr, null, 25).catch(() => null) : addressTxs(ctx.chain, addr, null, 10).catch(() => null),
    info.kind === "account" ? incomingTransfers(ctx.chain, addr, null, 25).catch(() => null) : null,
    info.kind !== "account" ? contractEvents(ctx, addr, null).catch(() => null) : null,
  ]);
  const seen = ctx.follower.seen.get(addr) ?? null;
  return {
    ...info,
    sent: await timedList(ctx, sent, "txs"),
    incoming: await timedList(ctx, incoming as any, "txs"),
    events: await timedList(ctx, evs, "events"),
    recent: seen,
  };
}

async function contractEvents(ctx: Ctx, addr: string, cursor: string | null) {
  const r = await events(ctx.chain, addr, cursor, 25);
  // Each event belongs to a transaction; reuse the decoded transaction to show it.
  const rows = await Promise.all(r.events.map(async (e: any) => {
    const d = await txDetail(ctx.chain, e.hash).catch(() => null);
    const ev = d?.eventViews[e.seq];
    return { hash: e.hash, height: e.height, seq: e.seq, name: ev?.name ?? null, fields: ev?.fields ?? [], token: ev?.token ?? null, ok: d?.status !== "failed" };
  }));
  return { events: rows, next: r.next };
}

export async function addressMore(ctx: Ctx, raw: string, what: string, u: URL) {
  const addr = normAddress(raw);
  if (!addr) throw new HttpError(404, "bad-address", "This is not a valid address.");
  const cursor = cursorOf(u);
  if (what === "txs") return timedList(ctx, await addressTxs(ctx.chain, addr, cursor, 25), "txs");
  if (what === "incoming") return timedList(ctx, (await incomingTransfers(ctx.chain, addr, cursor, 25)) as any, "txs");
  if (what === "events") return timedList(ctx, await contractEvents(ctx, addr, cursor), "events");
  throw new HttpError(404, "not-found", "Unknown list.");
}

export function contracts(ctx: Ctx) {
  const list = [...ctx.follower.seen.values()].sort((a, b) => b.calls - a.calls);
  const f = ctx.follower;
  return { contracts: list, window: { blocks: f.blocks.length, from: f.blocks[0]?.height ?? null, to: f.blocks[f.blocks.length - 1]?.height ?? null } };
}

type Sugg = { type: string; title: string; sub: string; href: string };

export async function search(ctx: Ctx, u: URL) {
  const q = (u.searchParams.get("q") ?? "").trim().slice(0, 120);
  const out: Sugg[] = [];
  let kind = "";
  let hint = "";
  let tone: "ok" | "warn" | "bad" | "info" = "info";
  const tip = ctx.follower.tip;
  const qn = q.replace(/[,_\s]/g, "").replace(/^#/, "");
  if (!q) return { q, kind, hint, tone, results: out };
  if (/^\d+$/.test(qn)) {
    const h = BigInt(qn);
    kind = "Block height";
    if (tip && h > tip) {
      tone = "warn";
      const mins = Math.round(Number(h - tip) * (ctx.follower.stats().blockTime ?? 2) / 60);
      hint = `Not produced yet. The chain is at #${tip.toLocaleString("en-US")}.`;
      out.push({ type: "none", title: `Block #${h.toLocaleString("en-US")}`, sub: `about ${mins < 120 ? `${Math.max(1, mins)} min` : mins < 2880 ? `${Math.round(mins / 60)} hours` : `${Math.round(mins / 1440).toLocaleString("en-US")} days`} from now`, href: `/block/${h}` });
    } else {
      tone = "ok";
      const b = await blockSummary(ctx.chain, h).catch(() => null);
      hint = b ? "Opens the block." : "The RPC has no record of this height.";
      if (!b) tone = "warn";
      out.push({ type: "block", title: `Block #${h.toLocaleString("en-US")}`, sub: b ? `${b.more ? "200+" : b.txCount} transactions · ${new Date(b.time).toISOString().slice(11, 19)} UTC` : "no record", href: `/block/${h}` });
    }
  } else if (/^0x[0-9a-f]*$/i.test(q)) {
    kind = "Hex";
    if (/^0x[0-9a-f]{64}$/i.test(q)) {
      const b = toBase58(Uint8Array.from(Buffer.from(q.slice(2), "hex")));
      const r = await resolve32(ctx, b);
      tone = "ok"; hint = "Thruput shows hashes and addresses in Base58; converted for you.";
      out.push(...r);
    } else {
      tone = "bad"; hint = "Thruput has no 0x… addresses. Paste the Base58 hash or address instead.";
    }
  } else if (/^Z[A-Z2-7]+$/.test(q)) {
    kind = "StrKey address";
    if (q.length !== 56) { tone = q.length < 56 ? "info" : "bad"; hint = q.length < 56 ? `Keep typing: a StrKey is 56 characters (${q.length} so far).` : "Too long for a StrKey (56 characters)."; }
    else {
      const a = normAddress(q);
      if (!a) { tone = "bad"; hint = "Checksum does not match. One character is probably mistyped."; out.push({ type: "none", title: "Not a valid address", sub: "Open to see why", href: `/address/${q}` }); }
      else { tone = "ok"; hint = `Checksum OK. Same account as Base58 ${a.slice(0, 6)}…${a.slice(-4)}.`; out.push(...(await resolve32(ctx, a, true))); }
    }
  } else if (B58.test(q)) {
    kind = "Hash or address";
    tone = "ok";
    const ok = bytes32(q) !== null;
    if (ok) { out.push(...(await resolve32(ctx, q))); hint = out[0]?.type === "tx" ? "Found a transaction with this hash." : "No transaction has this hash, so it is read as an address."; }
    else { tone = "bad"; hint = "Not 32 bytes of Base58. Check that you copied the whole value."; }
  }
  // Names: contracts seen recently, by name or method.
  if (/^[A-Za-z_][\w.:-]{1,}$/.test(q)) {
    const lq = q.toLowerCase();
    const named = [...ctx.follower.seen.values()].filter((s) => s.name?.toLowerCase().includes(lq) || Object.keys(s.methods).some((m) => m.toLowerCase().includes(lq)));
    if (named.length && !kind) { kind = "Name"; tone = "ok"; hint = `${named.length} contract${named.length > 1 ? "s" : ""} seen recently match.`; }
    for (const s of named.slice(0, 5)) out.push({ type: s.kind === "token" ? "token" : "contract", title: s.name ?? `${s.address.slice(0, 6)}…`, sub: `${s.address.slice(0, 6)}…${s.address.slice(-4)} · ${s.calls.toLocaleString("en-US")} recent calls`, href: `/address/${s.address}` });
    if (!named.length && !kind) { kind = "Name"; tone = "info"; hint = "No contract seen recently has this name. Names come from each contract's spec."; }
  }
  return { q, kind, hint, tone, results: out.slice(0, 6) };
}

async function resolve32(ctx: Ctx, b58: string, addressOnly = false): Promise<Sugg[]> {
  const out: Sugg[] = [];
  if (!addressOnly) {
    const d = await txDetail(ctx.chain, b58).catch(() => null);
    if (d) out.push({ type: "tx", title: d.text, sub: `Transaction · block #${Number(d.height).toLocaleString("en-US")} · ${d.status}`, href: `/tx/${b58}` });
  }
  if (!out.length) {
    const c = await contractInfo(ctx.chain, b58).catch(() => null);
    const label = c?.kind === "account" ? "Account" : c?.kind === "native-token" ? "Native token" : c?.kind === "token" ? "Token" : "Contract";
    out.push({ type: c?.kind === "account" ? "address" : c?.kind === "token" || c?.kind === "native-token" ? "token" : "contract", title: c?.name ?? `${b58.slice(0, 6)}…${b58.slice(-4)}`, sub: `${label} · ${strkey(b58)?.slice(0, 8) ?? ""}…`, href: `/address/${b58}` });
  }
  return out;
}

export { parseAddress };
