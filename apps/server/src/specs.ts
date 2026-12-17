// Contract identity and specs. Everything about a contract (name, methods, events, errors) comes from
// its own on-chain spec. Nothing here knows about any particular contract except the two built-ins
// every Thruput network has (the default wallet and the native token).
import { toBase58, fromBase58, hashContract } from "@thruputchain/client";
import { getEffectiveContractSpec } from "@thruputchain/client/actions";
import * as K2 from "@thruputchain/client/contract";
import { DefaultWalletSpec, ERC20Spec, ERC20Metadata } from "@thruputchain/client/contracts";
import { ContractType, HogexecPrecompiledNativeContracts, NATIVE_TOKEN_ADDRESS } from "@thruputchain/protocol";
import * as A1 from "@thruputchain/client-v1/actions";
import * as K1 from "@thruputchain/client-v1/contract";
import type { Chain } from "./rpc.ts";
import { Lru } from "./lru.ts";
import { defsOf, type Defs } from "./values.ts";

type Lib = typeof K2;
const nativeHash = (id: number) => toBase58(hashContract({ contract_type: ContractType.kNative, native_contract_id: id } as any));
export const WALLET_CODE = nativeHash(HogexecPrecompiledNativeContracts.kNativeContractDefaultWallet);
export const TOKEN_CODE = nativeHash(HogexecPrecompiledNativeContracts.kNativeContractNativeToken);
export const NATIVE_TOKEN = toBase58(NATIVE_TOKEN_ADDRESS as any);
export const NATIVE_DECIMALS = 7;

export type ContractKind = "account" | "contract" | "token" | "native-token" | "unknown";

export type Contract = {
  address: string;
  kind: ContractKind;
  /** Human name: the first interface in the spec, or the built-in name. */
  name: string | null;
  codeHash: string | null;
  size: number | null;
  /** "spec" when decodable; otherwise why not. */
  specStatus: "spec" | "builtin" | "none" | "unsupported" | "error";
  schema: number | null;
  spec: any | null;
  lib: Lib | null;
  defs: Defs;
  callDecoder: ((inv: any) => any) | null;
  eventDecoder: ((ev: any) => any) | null;
  isErc20: boolean;
  /** ERC20 metadata read from the contract itself, when it has the metadata views. */
  token?: { name: string | null; symbol: string | null; decimals: number | null } | null;
};

const cache = new Lru<string, Promise<Contract>>(5000, 10 * 60_000);

export function resetSpecs() {
  cache.clear();
}

function hasErc20(spec: any) {
  return !!spec?.interfaces?.some((i: any) => /^ERC20$/i.test(i.name) || i.methods?.some((m: any) => m.name === "transfer") && i.methods?.some((m: any) => /balance/.test(m.name)));
}

function build(address: string, base: Partial<Contract>, spec: any, lib: Lib | null): Contract {
  let callDecoder: Contract["callDecoder"] = null;
  let eventDecoder: Contract["eventDecoder"] = null;
  if (spec && lib) {
    try { callDecoder = lib.createContractCallDecoder(spec) as any; } catch { /* undecodable spec */ }
    try { eventDecoder = (lib as any).createContractEventDecoder(spec); } catch { /* no events */ }
  }
  return {
    address,
    kind: "unknown",
    name: null,
    codeHash: null,
    size: null,
    specStatus: spec ? "spec" : "none",
    schema: null,
    spec,
    lib,
    defs: defsOf(spec),
    callDecoder,
    eventDecoder,
    isErc20: hasErc20(spec),
    ...base,
  };
}

/** Name a contract after its spec: the first interface that is not a generic token/metadata add-on. */
function specName(spec: any): string | null {
  const ifaces: any[] = spec?.interfaces ?? [];
  const main = ifaces.find((i) => !/^ERC20Metadata$/.test(i.name)) ?? ifaces[0];
  return main?.name ?? null;
}

export function contractInfo(chain: Chain, address: string): Promise<Contract> {
  let p = cache.get(address);
  if (!p) {
    p = load(chain, address).catch((e) => {
      cache.delete(address);
      return build(address, { specStatus: "error", name: null }, null, null) as Contract & { error?: string };
    });
    cache.set(address, p);
  }
  return p;
}

async function load(chain: Chain, address: string): Promise<Contract> {
  const bytes = fromBase58(address, 32) as any;
  const eff: any = await getEffectiveContractSpec(chain.client, { address: bytes, context: "nested" });
  const sel = eff.selection && "contract" in eff.selection ? eff.selection.contract : null;
  const codeHash = sel ? toBase58(sel.hash) : null;
  const size = sel ? Number(sel.size) : null;
  if (!sel) {
    // No explicit deployment: an account running the network's default wallet.
    return build(address, { kind: "account", name: null, codeHash: WALLET_CODE, specStatus: "builtin" }, DefaultWalletSpec, K2);
  }
  if (codeHash === TOKEN_CODE || address === NATIVE_TOKEN) {
    return build(address, { kind: "native-token", name: "Native token", codeHash, size, specStatus: "builtin" }, ERC20Spec, K2);
  }
  if (codeHash === WALLET_CODE) {
    return build(address, { kind: "account", name: null, codeHash, size, specStatus: "builtin" }, DefaultWalletSpec, K2);
  }
  const art = eff.artifactSpec;
  if (art?.kind === "spec") {
    const c = build(address, { kind: "contract", codeHash, size, schema: art.schemaVersion ?? null }, art.spec, K2);
    if (c.isErc20) {
      const token = await tokenMeta(chain, bytes, art.spec);
      return { ...c, kind: "token", name: token?.symbol ?? token?.name ?? specName(art.spec), token };
    }
    return { ...c, kind: "contract", name: specName(art.spec) };
  }
  if (art?.kind === "unsupportedSchema") {
    // Older spec schema: read it with the previous client line.
    try {
      const legacy = await chain.legacy();
      const e1: any = await (A1 as any).getEffectiveContractSpec(legacy, { address: bytes, context: "nested" });
      if (e1.artifactSpec?.kind === "spec") {
        const c = build(address, { kind: "contract", codeHash, size, schema: e1.artifactSpec.schemaVersion ?? art.schemaVersion }, e1.artifactSpec.spec, K1 as unknown as Lib);
        return { ...c, kind: c.isErc20 ? "token" : "contract", name: specName(e1.artifactSpec.spec) };
      }
    } catch { /* fall through */ }
    return build(address, { kind: "contract", codeHash, size, specStatus: "unsupported", schema: art.schemaVersion ?? null }, null, null);
  }
  return build(address, { kind: "contract", codeHash, size, specStatus: "none" }, null, null);
}

/** A token's own name, symbol and decimals (ERC20Metadata views), or null when it has none. */
async function tokenMeta(chain: Chain, bytes: any, spec: any): Promise<Contract["token"]> {
  if (!spec?.interfaces?.some((i: any) => i.name === "ERC20Metadata")) return null;
  const r: any = await chain.client.readViews({ calls: [
    ERC20Metadata.v0_1.name.viewRequest({ address: bytes }),
    ERC20Metadata.v0_1.symbol.viewRequest({ address: bytes }),
    ERC20Metadata.v0_1.decimals.viewRequest({ address: bytes }),
  ] } as any).catch(() => null);
  const val = (i: number) => (r?.results?.[i]?.kind === "return" ? r.results[i].value : null);
  const dec = val(2);
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 40) : null);
  return { name: str(val(0)), symbol: str(val(1)), decimals: typeof dec === "bigint" && dec >= 0n && dec <= 30n ? Number(dec) : typeof dec === "number" ? dec : null };
}

/** Decode raw bytes as one value of a spec type, with the same codec the contract used. */
export function decodeAs(c: Contract, ty: any, bytes: Uint8Array): unknown {
  if (!c.lib || !c.spec) throw new Error("no spec");
  const spec = { ...c.spec, interfaces: [{ name: "__Value", vers: "0.0.1", throws: [], methods: [{ name: "v", args: [{ name: "v", ty }], return_type: { v: 0 }, effect: null }] }] };
  const named = c.lib.buildNamedCodecs(c.spec.type_defs ?? []);
  return (c.lib.decodeCalldata(spec as any, "__Value", "v", bytes, named) as any).v;
}

/** Find the declared error for abort data ("ff" + selector(8, LE) + payload), if the spec lists it. */
export function decodeAbort(c: Contract | null, data: Uint8Array): { name: string; value: unknown; ty: any } | null {
  if (!c?.spec || data.length < 9 || data[0] !== 0xff) return null;
  let sel = 0n;
  for (let i = 0; i < 8; i++) sel |= BigInt(data[1 + i]!) << BigInt(8 * i);
  for (const iface of c.spec.interfaces ?? []) {
    for (const t of iface.throws ?? []) {
      if (BigInt(t.selector) !== sel) continue;
      const name = t.ty?.named?.declared ?? "error";
      let value: unknown = null;
      try { value = decodeAs(c, t.ty, data.subarray(9)); } catch { /* keep the name */ }
      return { name, value, ty: t.ty };
    }
  }
  return null;
}
