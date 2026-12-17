// Follows the chain tip and keeps a window of recent blocks in memory: what the home page,
// activity strip, live updates, stats and "recently seen contracts" are built from.
import { toBase58 } from "@thruputchain/client";
import type { Chain } from "./rpc.ts";
import { blockSummary, header, txCount, blockMix, resetChain, type BlockSummary } from "./chain.ts";
import { resetSpecs } from "./specs.ts";
import { resetTx, type TxSummary } from "./tx.ts";

export type Burst = { from: string; to: string; blocks: number; peak: string; peakTx: number; peakMore: boolean; txs: number; start: number; end: number };
export type Seen = { address: string; name: string | null; kind: string; calls: number; lastHeight: string; methods: Record<string, number> };

const WINDOW = 1200;
const BACKFILL = 400;
const BUSY = 200;
const TX_PER_BLOCK = 12;
const POLL_MS = 1000;

export class Follower {
  chain: Chain;
  blocks: BlockSummary[] = []; // oldest → newest
  latestTxs: (TxSummary & { time: number })[] = [];
  seen = new Map<string, Seen>();
  exact = new Map<string, number>(); // exact tx counts for busy blocks
  version: any = null;
  networkHash: string | null = null;
  genesis: string | null = null;
  genesisTime: number | null = null;
  limits: any = null;
  tip = 0n;
  ready = false;
  error: string | null = null;
  startedAt = Date.now();
  private listeners = new Set<(ev: unknown) => void>();
  private stopped = false;
  private polling = false;

  constructor(chain: Chain) {
    this.chain = chain;
  }

  on(fn: (ev: unknown) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(ev: unknown) {
    for (const fn of this.listeners) { try { fn(ev); } catch { /* listener gone */ } }
  }

  async start() {
    await this.identify();
    const tip = (await this.chain.client.getChainTip()).blockHeight;
    const from = tip - BigInt(BACKFILL) + 1n > 1n ? tip - BigInt(BACKFILL) + 1n : 1n;
    // Backfill in chunks so the batch transport can group them.
    for (let h = from; h <= tip; h += 100n) {
      const end = h + 99n < tip ? h + 99n : tip;
      const hs: bigint[] = [];
      for (let x = h; x <= end; x++) hs.push(x);
      const got = await Promise.all(hs.map((x) => blockSummary(this.chain, x).catch(() => null)));
      for (const b of got) if (b) this.blocks.push(b);
    }
    this.tip = tip;
    this.ready = true;
    await this.decodeRecent(this.blocks.slice(-10));
    void this.countBusy();
    void this.loop();
    setInterval(() => void this.checkReset(), 60_000).unref();
  }

  stop() {
    this.stopped = true;
  }

  private async identify() {
    const [v, n, b1, b2, lim] = await Promise.all([
      this.chain.client.getVersionInfo().catch(() => null),
      this.chain.raw("getNetworkInfo").catch(() => null),
      header(this.chain, 1n).catch(() => null),
      header(this.chain, 2n).catch(() => null), // block 1 is genesis and carries no timestamp
      this.chain.raw("getServerLimits").catch(() => null),
    ]);
    this.version = v ? { release: (v as any).releaseVersion ?? null, wire: (v as any).wireFormat ?? null, implementation: (v as any).implementation ?? null, commit: (v as any).commitHash ?? null } : null;
    this.networkHash = (n as any)?.networkHash ?? null;
    this.genesis = b1?.hash ?? null;
    this.genesisTime = [b1?.time, b2?.time].find((t) => t && t > 1e12) ?? null;
    this.limits = lim;
  }

  private async checkReset() {
    try {
      const b1: any = await this.chain.client.getBlockByHeight({ blockHeight: 1n });
      const h = b1 ? toBase58(b1.blockHash) : null;
      if (this.genesis && h && h !== this.genesis) {
        // The chain was reset: everything cached describes a chain that no longer exists.
        resetChain(); resetSpecs(); resetTx();
        this.blocks = []; this.latestTxs = []; this.seen.clear(); this.exact.clear();
        this.genesis = h;
        await this.identify();
        this.emit({ type: "reset" });
      }
    } catch { /* try again next minute */ }
  }

  private async loop() {
    while (!this.stopped) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      if (this.polling) continue;
      this.polling = true;
      try {
        const tip = (await this.chain.client.getChainTip()).blockHeight;
        if (tip > this.tip) {
          // Never skip a block: catch up in steps of up to 100, and only advance past blocks we actually read.
          // After an outage longer than the window, older blocks would fall out of it anyway, so start fresh there.
          let from = this.tip + 1n;
          if (tip - this.tip > BigInt(WINDOW)) { from = tip - BigInt(WINDOW) + 1n; this.blocks = []; }
          const to = from + 99n < tip ? from + 99n : tip;
          const hs: bigint[] = [];
          for (let x = from; x <= to; x++) hs.push(x);
          const read = await Promise.all(hs.map((x) => blockSummary(this.chain, x).catch(() => null)));
          const got: BlockSummary[] = [];
          for (const b of read) { if (!b) break; got.push(b); }
          if (!got.length) throw new Error("no block read");
          this.tip = BigInt(got[got.length - 1]!.height);
          for (const b of got) this.blocks.push(b);
          if (this.blocks.length > WINDOW) this.blocks.splice(0, this.blocks.length - WINDOW);
          const txs = await this.decodeRecent(got.slice(-10)); // the home page lists 10 blocks
          this.error = null;
          for (const b of got) this.emit({ type: "block", block: b, txs: txs.filter((t) => t.height === b.height) });
          if (got.some((b) => b.more)) void this.countBusy();
        } else if (tip < this.tip - 50n) {
          await this.checkReset();
          this.tip = tip;
        }
      } catch (e: any) {
        this.error = "The RPC is not answering right now.";
      } finally {
        this.polling = false;
      }
    }
  }

  private async decodeRecent(blocks: BlockSummary[]) {
    const out: (TxSummary & { time: number })[] = [];
    const mixes = await Promise.all(blocks.map((b) => blockMix(this.chain, BigInt(b.height), TX_PER_BLOCK).catch(() => null)));
    for (const [i, b] of blocks.entries()) {
      const mix = mixes[i];
      if (!mix) continue;
      (b as any).mix = { groups: mix.groups, sampled: mix.sampled };
      for (const t0 of mix.txs) {
        const t = { ...t0, time: b.time };
        out.push(t);
        if (t.target) {
          const s = this.seen.get(t.target.address) ?? { address: t.target.address, name: t.target.name, kind: "contract", calls: 0, lastHeight: t.height, methods: {} };
          s.calls++;
          s.lastHeight = t.height;
          const m = t.text.match(/^[^.(]+\.([A-Za-z0-9_]+)\(/)?.[1] ?? (t.category === "transfer" ? "transfer" : null);
          if (m) s.methods[m] = (s.methods[m] ?? 0) + 1;
          this.seen.set(t.target.address, s);
        }
      }
    }
    // Newest first, as many as the home page shows.
    const fresh = out.slice().reverse();
    this.latestTxs = [...fresh, ...this.latestTxs.filter((t) => !fresh.some((f) => f.hash === t.hash))].slice(0, 40);
    return out;
  }

  /** Busy blocks have more than one page of transactions: count them exactly in the background. */
  private counting = false;
  private async countBusy() {
    if (this.counting) return;
    this.counting = true;
    try {
      for (const b of [...this.blocks].reverse()) {
        if (!b.more || this.exact.has(b.height)) continue;
        const n = await txCount(this.chain, BigInt(b.height)).catch(() => null);
        if (n != null) { this.exact.set(b.height, n); b.txCount = n; b.more = false; (b as any).busy = true; }
      }
    } finally {
      this.counting = false;
    }
  }

  stats() {
    // Block 1 of a fresh devnet has no timestamp (0); leave it out of rates.
    const bs = this.blocks.filter((b) => b.time > 1e12);
    const last = bs.slice(-100);
    const span = last.length > 1 ? (last[last.length - 1]!.time - last[0]!.time) / 1000 : 0;
    const blockTime = last.length > 1 ? span / (last.length - 1) : null;
    const windowSpan = bs.length > 1 ? (bs[bs.length - 1]!.time - bs[0]!.time) / 1000 : 0;
    const windowTx = bs.reduce((a, b) => a + b.txCount, 0);
    return {
      blockTime,
      // Same window as the count next to it, so "N txs · x tx/s · last M min" agree.
      txPerSec: windowSpan > 0 ? windowTx / windowSpan : null,
      window: { blocks: bs.length, seconds: windowSpan, txs: windowTx, partial: bs.some((b) => b.more) },
    };
  }

  bursts(): Burst[] {
    const out: Burst[] = [];
    let cur: Burst | null = null;
    for (const b of this.blocks) {
      const busy = b.txCount >= BUSY || b.more;
      if (busy) {
        if (!cur) cur = { from: b.height, to: b.height, blocks: 0, peak: b.height, peakTx: 0, peakMore: false, txs: 0, start: b.time, end: b.time };
        cur.to = b.height; cur.blocks++; cur.txs += b.txCount; cur.end = b.time;
        if (b.txCount > cur.peakTx) { cur.peakTx = b.txCount; cur.peak = b.height; cur.peakMore = b.more; }
      } else if (cur) {
        // A gap of quiet blocks ends a burst.
        out.push(cur); cur = null;
      }
    }
    if (cur) out.push(cur);
    return out.filter((x) => x.blocks >= 3);
  }
}
