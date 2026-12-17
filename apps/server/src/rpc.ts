// JSON-RPC access. One batching transport feeds both SDK clients: calls made in the same tick
// go out as one JSON-RPC batch, which matters because a single round trip can take most of a second.
import { HttpTransport, createThruputClient, type ThruputClient, type Transport } from "@thruputchain/client";
import * as V1 from "@thruputchain/client-v1";

type Pending = { method: string; params: unknown; resolve: (v: unknown) => void; reject: (e: unknown) => void };

const MAX_BATCH = 100;
const WINDOW_MS = 4;
const TIMEOUT_MS = 20_000;

export class BatchTransport implements Transport {
  private queue: Pending[] = [];
  private timer: NodeJS.Timeout | null = null;
  private single: HttpTransport;
  private id = 1;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    this.single = new HttpTransport(url, { timeoutMs: TIMEOUT_MS });
  }

  request<T>(method: string, params?: unknown): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ method, params, resolve: resolve as (v: unknown) => void, reject });
      if (this.queue.length >= MAX_BATCH) this.flush();
      else if (!this.timer) this.timer = setTimeout(() => this.flush(), WINDOW_MS);
    });
  }

  private flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    while (this.queue.length) void this.send(this.queue.splice(0, MAX_BATCH));
  }

  private async send(batch: Pending[]) {
    if (batch.length === 1) {
      const [p] = batch as [Pending];
      return this.single.request(p.method, p.params as any).then(p.resolve, p.reject);
    }
    const ids = batch.map(() => this.id++);
    const body = batch.map((p, i) => ({ jsonrpc: "2.0", id: ids[i], method: p.method, ...(p.params === undefined ? {} : { params: p.params }) }));
    let res: any[];
    try {
      const r = await fetch(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!r.ok) throw new Error(`RPC HTTP ${r.status}`);
      res = await r.json();
      if (!Array.isArray(res)) throw new Error("RPC batch not supported");
    } catch {
      // Batching failed as a whole (old node, proxy, timeout): fall back to one request each.
      for (const p of batch) this.single.request(p.method, p.params as any).then(p.resolve, p.reject);
      return;
    }
    const byId = new Map(res.map((x) => [x.id, x]));
    batch.forEach((p, i) => {
      const x = byId.get(ids[i]);
      if (x && "result" in x && !x.error) p.resolve(x.result);
      // Errors are re-asked singly so the SDK sees its own typed error objects.
      else this.single.request(p.method, p.params as any).then(p.resolve, p.reject);
    });
  }
}

export type Chain = {
  url: string;
  transport: BatchTransport;
  client: ThruputClient;
  /** Client 0.30 reads contract specs in the older schema (1) that 0.31 reports as unsupported. */
  legacy: () => Promise<any>;
  raw: <T = any>(method: string, params?: unknown) => Promise<T>;
};

export async function connect(url: string): Promise<Chain> {
  const transport = new BatchTransport(url);
  const client = await createThruputClient({ transport });
  let legacy: Promise<any> | null = null;
  return {
    url,
    transport,
    client,
    legacy: () => (legacy ??= V1.createThruputClient({ transport: transport as any }).catch((e: unknown) => { legacy = null; throw e; })),
    raw: (method, params) => transport.request(method, params),
  };
}
