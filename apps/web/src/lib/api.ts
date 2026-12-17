// Shapes returned by the explorer server (apps/server/src/api.ts) and a small fetch layer.

export type Category = "call" | "transfer" | "deploy" | "failed" | "other";

export interface MixGroup { key: string; label: string; category: Category; n: number }
export interface Mix { groups: MixGroup[]; sampled: number; total?: number; more?: boolean }

export interface BlockHeader {
  height: string; hash: string; time: number; proposer: string; prevHash: string;
  txsHash: string; storageHash: string; eventsHash: string; configHash: string; networkHash: string;
  proposalTxsHash: string; protocol: number; upgrades: number;
}
export interface BlockSummary extends BlockHeader { txCount: number; more: boolean; mix?: Mix }

export interface TxSummary {
  hash: string; height: string; from: string; status: "success" | "failed"; result: string;
  gasUsed: string; gasLimit: string; category: Category; text: string;
  target: { address: string; name: string | null } | null; calls: number; events: number;
}
export interface CallArg { name: string; type: string; value: string; address?: boolean }
export interface CallView {
  target: string; targetName: string | null; targetKind: string; iface: string | null; method: string | null;
  selector: string; gasLimit: string; args: CallArg[]; returns: string | null; decoded: boolean; note: string | null;
}
export interface EventField { name: string; type: string; value: string; address?: boolean }
export interface TokenMove { kind: string; from: string | null; to: string | null; amount: string; symbol: string }
export interface EventView {
  index: number; address: string; contractName: string | null; name: string | null; fields: EventField[];
  topics: string[]; data: string; token?: TokenMove | null;
}
export interface TxDetail extends TxSummary {
  root: CallView | null; callViews: CallView[]; eventViews: EventView[];
  failure: { name: string | null; value: string | null; raw: string } | null;
  deploys: number; mints: number; omittedCalls: number;
  input: { available: boolean; reason: string | null; xdr: string | null };
  receiptJson: unknown;
}

export interface Stats { blockTime: number | null; txPerSec: number | null; window: { blocks: number; seconds: number; txs: number; partial: boolean } }
export interface Burst { from: string; to: string; blocks: number; txs: number; peak: string; peakTx: number; peakMore?: boolean; start: number; end: number }
export interface Status {
  network: string; rpc: string; networkHash: string | null; genesis: string | null; genesisTime?: number | null;
  version: { release: string; wire: string; implementation: string; commit?: string } | null;
  tip: { height: string; hash: string; time: number } | null;
  ready: boolean; error: string | null; stats: Stats; bursts: Burst[];
  limits: Record<string, unknown> | null; nativeToken: string; now: number;
}

export interface Home { status: Status; blocks: BlockSummary[]; txs: TxSummary[]; activity: [number, number, number, number][] }

export interface BlockPage {
  block: BlockHeader; tip: string; txCount: number | null; countPending: boolean; mix: Mix;
  txs: TxSummary[]; next: string | null; index: { oldest: string; latest: string };
}

export interface TxPage { tx: TxDetail; block: BlockHeader | null; tip: string; blockTxCount: number | null; blockBusy: boolean }

export interface SpecMethod { name: string; args: { name: string; type: string }[]; returns: string; effect: string | null }
export interface SpecView {
  interfaces: { name: string; version: string | null; methods: SpecMethod[]; errors: string[] }[];
  events: { name: string; fields: { name: string; type: string }[] }[];
  types: number;
}
export interface AddrEvent { hash: string; height: string; seq: number; name: string | null; fields: EventField[]; token: TokenMove | null; ok: boolean }
export interface IncomingTx extends TxSummary { amount?: string; symbol?: string; token?: string }
export interface SeenContract { address: string; name: string | null; kind: string; calls: number; lastHeight: string; methods: Record<string, number> }

export interface AddressPage {
  address: string; strkey: string; kind: "account" | "contract" | "token" | "native-token" | "unknown";
  name: string | null; codeHash: string | null; size: number | null; specStatus: string; schema: number | null;
  balance: { raw: string; formatted: string; stateHeight: string } | null;
  spec: SpecView | null;
  sent: { txs: TxSummary[]; next: string | null };
  incoming: { txs: IncomingTx[]; next: string | null } | null;
  events: { events: AddrEvent[]; next: string | null } | null;
  recent: SeenContract | null;
  token?: { name: string | null; symbol: string | null; decimals: number | null; supply: string | null } | null;
}

export interface SearchResult { type: string; title: string; sub: string; href: string }
export interface SearchAnswer { q: string; kind: string; hint: string; tone: "ok" | "warn" | "bad" | "info"; results: SearchResult[] }

export class ApiError extends Error {
  status: number;
  kind: string;
  body: Record<string, unknown>;
  constructor(status: number, body: Record<string, unknown>) {
    super(typeof body.error === "string" ? body.error : `Request failed (${status})`);
    this.status = status;
    this.kind = typeof body.kind === "string" ? body.kind : "error";
    this.body = body;
  }
}

export async function api<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { signal, headers: { accept: "application/json" } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, { error: "The explorer server cannot be reached.", kind: "offline" });
  }
  let body: unknown = null;
  try { body = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) throw new ApiError(res.status, (body as Record<string, unknown>) ?? {});
  return body as T;
}
