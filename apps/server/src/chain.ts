// Blocks, addresses, search: thin reads over the RPC with caching. Committed data never changes,
// so blocks and transactions are cached by height/hash; tip-relative data is not.
import { toBase58, toHex0x, fromBase58, hashFromBase58, formatUnits, addressToStrkey, parseAddress } from "@thruputchain/client";
import type { Chain } from "./rpc.ts";
import { Lru } from "./lru.ts";
import { contractInfo, NATIVE_TOKEN, NATIVE_DECIMALS } from "./specs.ts";
import { txDetail, summaryOf, type TxSummary } from "./tx.ts";
import { plain, typeName } from "./values.ts";

export type BlockHeader = {
  height: string;
  hash: string;
  time: number; // ms since epoch
  proposer: string;
  prevHash: string;
  txsHash: string;
  storageHash: string;
  eventsHash: string;
  configHash: string;
  networkHash: string;
  proposalTxsHash: string;
  protocol: number;
  upgrades: number;
};
export type BlockSummary = BlockHeader & { txCount: number; more: boolean };

const headers = new Lru<string, Promise<BlockHeader | null>>(20000);
const firstPages = new Lru<string, Promise<{ hashes: string[]; next: string | null }>>(5000);
const counts = new Lru<string, Promise<number>>(5000);

export function resetChain() {
  headers.clear();
  firstPages.clear();
  counts.clear();
}

const b58 = (u: any) => toBase58(u);

/** Exactly 32 bytes of Base58, or null. (The SDK decoder accepts shorter input.) */
export function bytes32(s: string): Uint8Array | null {
  try {
    const b = fromBase58(s, 32) as unknown as Uint8Array;
    return b.length === 32 ? b : null;
  } catch { return null; }
}

export function strkey(addr: string) {
  const b = bytes32(addr);
  try { return b ? addressToStrkey(b as any) : null; } catch { return null; }
}

/** Accept base58 or Z… StrKey; return base58 or null. */
export function normAddress(input: string): string | null {
  const s = input.trim();
  try {
    if (/^Z[A-Z2-7]{55}$/.test(s)) return toBase58(parseAddress(s) as any);
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) { const b = bytes32(s); return b ? toBase58(b as any) : null; }
  } catch { /* invalid */ }
  return null;
}

export function header(chain: Chain, height: bigint): Promise<BlockHeader | null> {
  const k = height.toString();
  let p = headers.get(k);
  if (!p) {
    p = chain.client.getBlockByHeight({ blockHeight: height }).then((b: any) => {
      if (!b) { headers.delete(k); return null; }
      return {
        height: b.blockHeight.toString(),
        hash: b58(b.blockHash),
        time: Number(BigInt(b.blockTimepoint) / 1_000_000n),
        proposer: b58(b.proposer),
        prevHash: b58(b.prevBlockHash),
        txsHash: b58(b.txsHash),
        storageHash: b58(b.storageHash),
        eventsHash: b58(b.eventsHash),
        configHash: b58(b.configHash),
        networkHash: b58(b.networkHash),
        proposalTxsHash: b58(b.proposalTxsHash),
        protocol: Number(b.protocol ?? 0),
        upgrades: b.upgrades?.length ?? 0,
      };
    }, (e: unknown) => { headers.delete(k); throw e; });
    headers.set(k, p);
  }
  return p;
}

const PAGE = 200;

/** First page of a block's transactions (hash order) and whether there are more. */
export function firstPage(chain: Chain, height: bigint) {
  const k = height.toString();
  let p = firstPages.get(k);
  if (!p) {
    p = blockTxPage(chain, height, null, PAGE).then((r) => ({ hashes: r.hashes, next: r.next }), (e) => { firstPages.delete(k); throw e; });
    firstPages.set(k, p);
  }
  return p;
}

export async function blockTxPage(chain: Chain, height: bigint, cursor: string | null, limit = 50) {
  const page: any = await chain.client.getTransactionsByBlock({
    blockHeight: height,
    ...(cursor ? { cursor } : { start: { order: "ascending" } }),
    limit,
  } as any);
  return {
    hashes: page.transactions.map((r: any) => b58(r.transactionHash)) as string[],
    next: (page.nextCursor ?? null) as string | null,
    oldest: page.oldestIndexedBlockHeight.toString() as string,
    latest: page.latestIndexedBlockHeight.toString() as string,
  };
}

/** Exact transaction count: one page for normal blocks, a walk of pages for busy ones. */
export function txCount(chain: Chain, height: bigint): Promise<number> {
  const k = height.toString();
  let p = counts.get(k);
  if (!p) {
    p = (async () => {
      const first = await firstPage(chain, height);
      let n = first.hashes.length;
      let next = first.next;
      while (next) {
        const r = await blockTxPage(chain, height, next, PAGE);
        n += r.hashes.length;
        next = r.next;
      }
      return n;
    })().catch((e) => { counts.delete(k); throw e; });
    counts.set(k, p);
  }
  return p;
}

export async function blockSummary(chain: Chain, height: bigint): Promise<BlockSummary | null> {
  const [h, page] = await Promise.all([header(chain, height), firstPage(chain, height)]);
  if (!h) return null;
  return { ...h, txCount: page.hashes.length, more: !!page.next };
}

/** Decode up to `n` transactions of a block and tally their categories. */
export async function blockMix(chain: Chain, height: bigint, n = 40) {
  const page = await firstPage(chain, height);
  const pick = page.hashes.slice(0, n);
  const txs = (await Promise.all(pick.map((h) => txDetail(chain, h).catch(() => null)))).filter(Boolean).map((d) => summaryOf(d!));
  const mix: Record<string, number> = {};
  for (const t of txs) mix[t.category] = (mix[t.category] ?? 0) + 1;
  // Group by what was called, so a block reads "38 × Fibonacci.compute, 2 × transfer".
  const groups = new Map<string, { key: string; label: string; category: string; n: number }>();
  for (const t of txs) {
    const label = t.category === "transfer" ? "Token transfer" : t.category === "deploy" ? "Contract deploy" : t.text.replace(/\(.*$/, "").replace(/ → .*/, "");
    const key = `${t.category}:${label}`;
    const g = groups.get(key) ?? { key, label, category: t.category, n: 0 };
    g.n++;
    groups.set(key, g);
  }
  return { sampled: txs.length, total: page.hashes.length, more: !!page.next, mix, groups: [...groups.values()].sort((a, b) => b.n - a.n), txs };
}

export async function balanceOf(chain: Chain, address: string) {
  const r: any = await chain.client.getBalance({ address: fromBase58(address, 32) as any } as any);
  return { raw: r.rawBalance.toString(), formatted: formatUnits(BigInt(r.rawBalance), NATIVE_DECIMALS), stateHeight: r.stateBlockHeight.toString() };
}

export async function addressTxs(chain: Chain, address: string, cursor: string | null, limit = 25) {
  const refs: { hash: string; height: string }[] = [];
  let next: string | null = cursor;
  for (let i = 0; i < 12 && refs.length < limit; i++) {
    const page: any = await chain.client.getTransactionsByRootAddress({
      address: fromBase58(address, 32) as any,
      ...(next ? { cursor: next } : { start: { order: "descending", anchor: { kind: "atEnd" } } }),
      limit: limit - refs.length,
    } as any);
    for (const r of page.transactions) refs.push({ hash: b58(r.transactionHash), height: r.blockHeight.toString() });
    next = page.nextCursor ?? null;
    if (!next) break;
  }
  const txs = await Promise.all(refs.map(async (r) => {
    const d = await txDetail(chain, r.hash).catch(() => null);
    return d ? summaryOf(d) : ({ hash: r.hash, height: r.height, text: "Transaction", category: "other", status: "success" } as TxSummary);
  }));
  return { txs, next };
}

/** Events by emitter (newest first), optionally narrowed by topics. */
export async function events(chain: Chain, emitter: string, cursor: string | null, limit = 25, topics?: Record<string, string[]>) {
  const filters = [{ addresses: [fromBase58(emitter, 32) as any], ...(topics ? { topics: Object.fromEntries(Object.entries(topics).map(([k, v]) => [k, v.map((h) => Uint8Array.from(Buffer.from(h.slice(2), "hex")))])) } : {}) }];
  const out: { hash: string; height: string; seq: number }[] = [];
  let next: string | null = cursor;
  // Pages can be empty but not final: the index scans a height range per page. Walk a bounded
  // number of pages so sparse histories still show something.
  for (let i = 0; i < 12 && out.length < limit; i++) {
    const page: any = await chain.client.getEvents({
      filters,
      ...(next ? { cursor: next } : { start: { order: "descending", anchor: { kind: "atEnd" } } }),
      limit: limit - out.length,
    } as any);
    for (const e of page.events) out.push({ hash: b58(e.transactionHash), height: e.blockHeight.toString(), seq: e.sequenceNumber });
    next = page.nextCursor ?? null;
    if (!next) break;
  }
  return { events: out, next };
}

const TRANSFER_TOPIC = "0x5229153abd7aabc422c9e2217845f087f3819787d3d72375155f4c65f2089cce";

/** Native-token transfers into an address: the public index lists only what an account sent. */
export async function incomingTransfers(chain: Chain, address: string, cursor: string | null, limit = 25) {
  const to = toHex0x(fromBase58(address, 32) as any);
  const r = await events(chain, NATIVE_TOKEN, cursor, limit, { topic0: [TRANSFER_TOPIC], topic2: [to] });
  const txs = await Promise.all(r.events.map(async (e: any) => {
    const d = await txDetail(chain, e.hash).catch(() => null);
    const ev = d?.eventViews[e.seq];
    return { hash: e.hash, height: e.height, from: ev?.token?.from ?? null, amount: ev?.token?.amount ?? null, symbol: ev?.token?.symbol ?? "native tokens", ok: d?.status !== "failed" };
  }));
  return { txs, next: r.next };
}

export async function addressInfo(chain: Chain, address: string) {
  const c = await contractInfo(chain, address);
  const bal = await balanceOf(chain, address).catch(() => null);
  const spec = c.spec && c.kind !== "account" ? specView(c) : null;
  return {
    address,
    strkey: strkey(address),
    kind: c.kind,
    name: c.name,
    codeHash: c.codeHash,
    size: c.size,
    specStatus: c.specStatus,
    schema: c.schema,
    balance: bal,
    spec,
    token: c.kind === "native-token" ? { name: "Native token", symbol: null, decimals: NATIVE_DECIMALS } : c.token ?? null,
  };
}

function specView(c: any) {
  const s = c.spec;
  return {
    interfaces: (s.interfaces ?? []).map((i: any) => ({
      name: i.name,
      version: i.vers,
      methods: (i.methods ?? []).map((m: any) => ({
        name: m.name,
        args: (m.args ?? []).map((a: any) => ({ name: a.name, type: typeName(a.ty) })),
        returns: typeName(m.return_type),
        effect: m.effect == null ? null : ["", "pure", "read-only", "changes state"][Number(m.effect)] ?? null,
      })),
      errors: (i.throws ?? []).map((t: any) => typeName(t.ty)),
    })),
    events: (s.events ?? []).map((e: any) => ({
      name: typeof e.name === "object" ? e.name.declared : String(e.name),
      fields: [...(e.topics ?? []), ...(e.fields ?? [])].map((f: any) => ({ name: f.name, type: typeName(f.ty) })),
    })),
    types: (s.type_defs ?? []).length,
  };
}

export function chainPlain(x: unknown) {
  return plain(x);
}

export { hashFromBase58 };
