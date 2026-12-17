// One transaction, decoded generically: unwrap the wallet call, decode each inner call, its result and
// its events with the target's own spec, then describe it in one plain sentence.
import { toBase58, toHex0x, fromBase58, hashFromBase58, formatUnits, isThruputError } from "@thruputchain/client";
import { readTransactionInput, describeDefaultWalletRequests } from "@thruputchain/client/actions";
import { decodeERC20Event, ERC20Metadata } from "@thruputchain/client/contracts";
import type { Chain } from "./rpc.ts";
import { Lru } from "./lru.ts";
import { contractInfo, decodeAbort, decodeAs, NATIVE_TOKEN, NATIVE_DECIMALS, type Contract } from "./specs.ts";
import { fmtValue, typeName, plain, isAddressTy } from "./values.ts";

export type Category = "call" | "transfer" | "deploy" | "failed" | "other";

export type Arg = { name: string; type: string; value: string; address?: boolean };
export type CallView = {
  target: string;
  targetName: string | null;
  targetKind: string;
  iface: string | null;
  method: string | null;
  selector: string;
  gasLimit: string;
  args: Arg[];
  returns: string | null;
  decoded: boolean;
  note: string | null;
};
export type EventView = {
  index: number;
  address: string;
  contractName: string | null;
  name: string | null;
  fields: Arg[];
  topics: string[];
  data: string;
  token?: { kind: "transfer" | "mint" | "burn"; from: string | null; to: string | null; amount: string; symbol: string };
};
export type TxSummary = {
  hash: string;
  height: string;
  from: string | null;
  status: "success" | "failed";
  result: string;
  gasUsed: string;
  gasLimit: string | null;
  category: Category;
  text: string;
  /** Contract the transaction was mainly about (first non-wallet target). */
  target: { address: string; name: string | null } | null;
  calls: number;
  events: number;
};
export type TxDetail = TxSummary & {
  root: CallView | null;
  callViews: CallView[];
  eventViews: EventView[];
  failure: { name: string | null; value: string | null; raw: string | null } | null;
  deploys: number;
  mints: number;
  omittedCalls: number;
  input: { available: boolean; reason: string | null; xdr: string | null };
  receiptJson: unknown;
};

const ZERO = "11111111111111111111111111111111";
const details = new Lru<string, Promise<TxDetail | null>>(4000);
const tokenMeta = new Lru<string, Promise<{ symbol: string; decimals: number; name: string | null }>>(2000, 30 * 60_000);

export function resetTx() {
  details.clear();
  tokenMeta.clear();
}

async function tokenInfo(chain: Chain, address: string) {
  if (address === NATIVE_TOKEN) return { symbol: "native tokens", decimals: NATIVE_DECIMALS, name: "Native token" };
  let p = tokenMeta.get(address);
  if (!p) {
    p = (async () => {
      const a = fromBase58(address, 32) as any;
      const r: any = await chain.client.readViews({ calls: [
        ERC20Metadata.v0_1.name.viewRequest({ address: a }),
        ERC20Metadata.v0_1.symbol.viewRequest({ address: a }),
        ERC20Metadata.v0_1.decimals.viewRequest({ address: a }),
      ] } as any).catch(() => null);
      const val = (i: number) => (r?.results?.[i]?.kind === "return" ? r.results[i].value : null);
      const dec = val(2);
      return {
        name: val(0) ?? null,
        symbol: val(1) ?? "tokens",
        decimals: typeof dec === "bigint" && dec >= 0n && dec <= 30n ? Number(dec) : 0,
      };
    })();
    tokenMeta.set(address, p);
  }
  return p;
}

const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** Token amount with thousands separators; exact for any size (no float rounding). */
export const amountText = (raw: bigint, decimals: number) => {
  const neg = raw < 0n;
  const [i, f] = formatUnits(neg ? -raw : raw, decimals).split(".");
  return (neg ? "-" : "") + BigInt(i!).toLocaleString("en-US") + (f && /[1-9]/.test(f) ? "." + f.replace(/0+$/, "") : "");
};

async function describeCall(chain: Chain, inv: any): Promise<{ view: CallView; c: Contract; decoded: any }> {
  const target = toBase58(inv.invoked_address);
  const c = await contractInfo(chain, target);
  const view: CallView = {
    target,
    targetName: c.name,
    targetKind: c.kind,
    iface: null,
    method: null,
    selector: toHex0x(inv.entrypoint),
    gasLimit: inv.gas_limit.toString(),
    args: [],
    returns: null,
    decoded: false,
    note: c.specStatus === "unsupported" ? `Spec schema ${c.schema} not readable yet` : c.specStatus === "none" ? "No spec published" : null,
  };
  let decoded: any = null;
  if (c.callDecoder) {
    try { decoded = c.callDecoder(inv); } catch { decoded = null; }
    if (decoded) {
      view.decoded = true;
      view.iface = decoded.interfaceName;
      view.method = decoded.methodName;
      const m = c.spec.interfaces.find((i: any) => i.name === decoded.interfaceName)?.methods.find((x: any) => x.name === decoded.methodName);
      view.args = (m?.args ?? []).map((a: any) => ({
        name: a.name,
        type: typeName(a.ty),
        value: fmtValue(decoded.args?.[a.name], a.ty, c.defs),
        ...(isAddressTy(a.ty) ? { address: true } : {}),
      }));
      (view as any)._ret = m?.return_type;
    } else view.note = "Unknown method for this contract's spec";
  }
  return { view, c, decoded };
}

function decodeReturn(c: Contract, view: CallView, bytes: Uint8Array | null) {
  const ty = (view as any)._ret;
  delete (view as any)._ret;
  if (!bytes || !ty || ty.v === 0) return;
  try { view.returns = fmtValue(decodeAs(c, ty, bytes), ty, c.defs); } catch { view.returns = toHex0x(bytes); }
}

async function describeEvents(chain: Chain, events: any[]): Promise<EventView[]> {
  return Promise.all(events.slice(0, 200).map(async (ev, index) => {
    const address = toBase58(ev.address);
    const c = await contractInfo(chain, address);
    const view: EventView = { index, address, contractName: c.name, name: null, fields: [], topics: ev.topics.map((t: Uint8Array) => toHex0x(t)), data: toHex0x(ev.data) };
    let d: any = null;
    if (c.kind === "native-token" || c.isErc20) {
      try { d = decodeERC20Event(ev); } catch { d = null; }
      if (d && (d.name === "TransferEvent" || d.name === "MintEvent")) {
        const t = await tokenInfo(chain, address);
        const from = d.name === "MintEvent" ? null : toBase58(d.topics.from);
        const to = toBase58(d.topics.to);
        view.token = {
          kind: d.name === "MintEvent" || from === ZERO ? "mint" : to === ZERO ? "burn" : "transfer",
          from, to, amount: amountText(BigInt(d.fields.amount), t.decimals), symbol: t.symbol,
        };
      }
    }
    if (!d && c.eventDecoder) { try { d = c.eventDecoder(ev); } catch { d = null; } }
    if (d) {
      view.name = String(d.name).replace(/^.*::/, "").replace(/\s*\(.*\)$/, "");
      const all = { ...(d.topics ?? {}), ...(d.fields ?? {}) };
      view.fields = Object.entries(all).map(([k, v]) => ({ name: k, type: "", value: fmtValue(v, undefined, c.defs), ...(v instanceof Uint8Array && v.length === 32 ? { address: true } : {}) }));
    }
    return view;
  }));
}

const unit = (amount: string, symbol: string) => (amount === "1" && symbol === "native tokens" ? "native token" : symbol);

export function sentence(calls: CallView[], events: EventView[], deploys: number, ok: boolean, deployed: { address: string; name: string | null } | null): { text: string; category: Category } {
  const tokenMoves = events.filter((e) => e.token);
  const main = calls[0];
  const more = calls.length > 1 ? ` (+${calls.length - 1} more call${calls.length > 2 ? "s" : ""})` : "";
  let category: Category = "other";
  let text = "";
  if (deploys > 0 || main?.method === "deploy" && main.targetKind === "account") {
    category = "deploy";
    text = deploys > 1 ? `Deployed ${deploys} contracts` : deployed ? `Deployed ${deployed.name ?? "a contract"} at ${shortAddr(deployed.address)}` : "Deployed a contract";
    if (!ok) text = deploys > 1 ? `Tried to deploy ${deploys} contracts` : "Tried to deploy a contract";
  } else if (main && (main.targetKind === "native-token" || main.targetKind === "token") && /^transfer/.test(main.method ?? "") && tokenMoves[0]?.token) {
    const t = tokenMoves[0].token;
    category = "transfer";
    text = `${ok ? "Sent" : "Tried to send"} ${t.amount} ${unit(t.amount, t.symbol)} to ${shortAddr(t.to ?? "")}`;
  } else if (main && main.targetKind === "token" && main.method === "mint" && tokenMoves[0]?.token) {
    const t = tokenMoves[0].token;
    category = "transfer";
    text = `Minted ${t.amount} ${unit(t.amount, t.symbol)} to ${shortAddr(t.to ?? "")}`;
  } else if (main?.decoded) {
    category = "call";
    const name = main.targetName ?? main.iface ?? shortAddr(main.target);
    const args = main.args.map((a) => (a.address ? shortAddr(a.value) : a.value)).join(", ");
    text = `${ok ? "" : "Tried "}${name}.${main.method}(${args.length > 60 ? "…" : args})${main.returns && ok ? ` → ${main.returns}` : ""}`;
  } else if (main) {
    category = "other";
    text = `Called ${main.targetName ?? shortAddr(main.target)}${main.method ? "." + main.method : ` (${main.selector.slice(0, 10)})`}`;
  } else text = "Transaction";
  if (!ok) category = "failed";
  return { text: text + more, category };
}

export function txDetail(chain: Chain, hash: string): Promise<TxDetail | null> {
  let p = details.get(hash);
  if (!p) {
    p = loadDetail(chain, hash).catch((e) => {
      details.delete(hash);
      throw e;
    });
    details.set(hash, p);
  }
  return p;
}

async function loadDetail(chain: Chain, hash: string): Promise<TxDetail | null> {
  const txh = hashFromBase58(hash) as any;
  const [receipt, input] = await Promise.all([
    chain.client.getTransactionReceipt({ transactionHash: txh }),
    readTransactionInput(chain.client, { transactionHash: txh }).catch((e: unknown) => ({ status: "error", error: e }) as any),
  ]);
  if (!receipt) {
    details.delete(hash); // not committed (yet): do not cache the miss
    return null;
  }
  const ex: any = receipt.execution;
  const result: string = ex && "result" in ex ? ex.result : "unsupported";
  const ok = result === "return";
  let root: CallView | null = null;
  let callViews: CallView[] = [];
  let from: string | null = null;
  let deploys = 0;
  let mints = 0;
  let omitted = 0;
  let gasLimit: string | null = null;
  let walletReturns: Uint8Array[] | null = null;
  const inputOk = input?.status === "available";
  const contracts: Contract[] = [];
  if (inputOk) {
    const tx = input.transaction;
    deploys = tx.contracts_to_deploy?.length ?? 0;
    gasLimit = tx.invocation.gas_limit.toString();
    const r = await describeCall(chain, tx.invocation);
    root = r.view;
    from = root.target;
    if (r.c.kind === "account" && r.decoded?.methodName === "execute") {
      try {
        const req = describeDefaultWalletRequests(tx.invocation);
        if (!req) throw new Error("not a wallet batch");
        mints = req.mints.length;
        const calls = req.calls.slice(0, 32);
        omitted = Math.max(0, req.calls.length - calls.length);
        const inner = await Promise.all(calls.map((cl: any) => describeCall(chain, cl.invocation)));
        callViews = inner.map((x) => x.view);
        contracts.push(...inner.map((x) => x.c));
        if (ok) {
          try {
            const out: any = r.decoded.method.decodeReceiptOutcome(receipt);
            if (out?.kind === "return" && Array.isArray(out.value)) walletReturns = out.value;
          } catch { /* wallet return not decodable */ }
        }
        inner.forEach((x, i) => decodeReturn(x.c, x.view, walletReturns?.[i] ?? null));
      } catch {
        root.note = "Wallet request could not be read";
      }
    } else {
      // Called a contract directly (not through a wallet).
      callViews = [root];
      contracts.push(r.c);
      if (ok && ex.returnData) decodeReturn(r.c, root, ex.returnData);
    }
    if (root && root !== callViews[0]) delete (root as any)._ret;
  }
  const eventViews = await describeEvents(chain, receipt.events as any[]);
  let failure: TxDetail["failure"] = null;
  if (!ok) {
    const raw: Uint8Array | null = ex?.abortData ?? null;
    let named: ReturnType<typeof decodeAbort> = null;
    for (const c of contracts) {
      named = raw ? decodeAbort(c, raw) : null;
      if (named) {
        failure = { name: named.name, value: named.value == null ? null : fmtValue(named.value, named.ty, c.defs), raw: toHex0x(raw!) };
        break;
      }
    }
    if (!failure) failure = { name: result === "abort" ? null : result, value: null, raw: raw ? toHex0x(raw) : null };
  }
  // A wallet deploy returns the new contract's address; name it from its own spec.
  let deployed: { address: string; name: string | null } | null = null;
  const dep = callViews.find((cv) => cv.targetKind === "account" && cv.method === "deploy" && cv.returns && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(cv.returns));
  if (dep?.returns && ok) {
    const c = await contractInfo(chain, dep.returns).catch(() => null);
    deployed = { address: dep.returns, name: c?.name ?? null };
  }
  const s = sentence(callViews, eventViews, deploys, ok, deployed);
  const mainTarget = deployed ? { target: deployed.address, targetName: deployed.name } : callViews.find((cv) => cv.targetKind !== "account") ?? null;
  return {
    hash,
    height: receipt.blockHeight.toString(),
    from,
    status: ok ? "success" : "failed",
    result,
    gasUsed: receipt.gasUsed.toString(),
    gasLimit,
    category: s.category,
    text: s.text,
    target: mainTarget ? { address: mainTarget.target, name: mainTarget.targetName } : null,
    calls: callViews.length,
    events: receipt.events.length,
    root,
    callViews,
    eventViews,
    failure,
    deploys,
    mints,
    omittedCalls: omitted,
    input: inputOk
      ? { available: true, reason: null, xdr: toHex0x(input.transactionXdr) }
      : { available: false, reason: input?.status === "unavailable" ? "The node no longer keeps this transaction's input." : "Input could not be read.", xdr: null },
    receiptJson: plain(receipt),
  };
}

export function summaryOf(d: TxDetail): TxSummary {
  const { hash, height, from, status, result, gasUsed, gasLimit, category, text, target, calls, events } = d;
  return { hash, height, from, status, result, gasUsed, gasLimit, category, text, target, calls, events };
}

export async function txStatus(chain: Chain, hash: string) {
  try {
    const s: any = await chain.client.getTransactionStatus({ transactionHash: hashFromBase58(hash) as any });
    return plain(s);
  } catch (e) {
    if (isThruputError(e as any, "nativeRpcError")) return { status: "unknown" };
    throw e;
  }
}
