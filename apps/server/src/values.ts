// Turns decoded contract values into short display text, guided by the spec type when we have it.
import { toBase58, toHex0x } from "@thruputchain/client";
import { specIdKey } from "@thruputchain/client/contract";

export type Ty = { v: number; [k: string]: any } | undefined;
export type Defs = Map<string, any>;

const K = {
  Void: 0, Bool: 1, U32: 2, I32: 3, U64: 4, I64: 5, U128: 6, I128: 7, String: 8, Bytes: 9, Address: 10,
  Option: 11, Vector: 12, Tuple: 13, Named: 14, U8: 15, Array: 16, SignedToken: 17, U256: 18, I256: 19,
  Encoded: 20, Opaque: 21, AnyOf: 22, TypeParam: 23,
} as const;

const INT_NAMES: Record<number, string> = { 2: "u32", 3: "i32", 4: "u64", 5: "i64", 6: "u128", 7: "i128", 15: "u8", 18: "u256", 19: "i256" };

export function defsOf(spec: any): Defs {
  const m: Defs = new Map();
  for (const d of spec?.type_defs ?? []) {
    const id = d.struct_def?.name ?? d.enum_def?.name ?? d.union_def?.name;
    if (id) m.set(specIdKey(id), d);
  }
  return m;
}

export function typeName(ty: Ty, depth = 0): string {
  if (!ty || depth > 4) return "?";
  if (INT_NAMES[ty.v]) return INT_NAMES[ty.v]!;
  switch (ty.v) {
    case K.Void: return "()";
    case K.Bool: return "bool";
    case K.String: return "string";
    case K.Bytes: return "bytes";
    case K.Address: return "address";
    case K.Option: return `Option<${typeName(ty.option_inner, depth + 1)}>`;
    case K.Vector: return `Vec<${typeName(ty.vector?.element ?? ty.vector?.inner ?? ty.vector?.ty, depth + 1)}>`;
    case K.Tuple: return `(${(ty.tuple ?? []).map((t: Ty) => typeName(t, depth + 1)).join(", ")})`;
    case K.Named: return String(ty.named?.declared ?? "named");
    case K.Array: return `[${typeName(ty.array?.element ?? ty.array?.ty, depth + 1)}; ${ty.array?.len ?? ty.array?.size ?? "?"}]`;
    case K.SignedToken: return "SignedToken";
    case K.Encoded: return `Encoded<${typeName(ty.encoded_inner, depth + 1)}>`;
    default: return "value";
  }
}

const MAX_TEXT = 160;
const clip = (s: string, n = MAX_TEXT) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Short, human text for one decoded value. Addresses come out as base58. */
export function fmtValue(value: unknown, ty?: Ty, defs?: Defs, depth = 0): string {
  if (depth > 5) return "…";
  if (value === undefined) return "?";
  if (value === null) return "None";
  if (ty?.v === K.Void) return "()";
  if (ty?.v === K.Option) return value == null ? "None" : fmtValue(value, ty.option_inner, defs, depth + 1);
  if (ty?.v === K.Encoded) return fmtValue(value, ty.encoded_inner, defs, depth + 1);
  if (value instanceof Uint8Array) {
    if (ty?.v === K.Address || (!ty && value.length === 32)) return toBase58(value);
    if (ty?.v === K.String) return JSON.stringify(new TextDecoder().decode(value));
    return clip(toHex0x(value), 70);
  }
  if (typeof value === "bigint" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "string") return ty?.v === K.String || !ty ? JSON.stringify(clip(value, 80)) : value;
  if (Array.isArray(value)) {
    const el = ty?.v === K.Vector ? (ty.vector?.element ?? ty.vector?.inner ?? ty.vector?.ty) : ty?.v === K.Array ? (ty.array?.element ?? ty.array?.ty) : undefined;
    if (ty?.v === K.Tuple) return `(${value.map((x, i) => fmtValue(x, ty.tuple?.[i], defs, depth + 1)).join(", ")})`;
    const shown = value.slice(0, 6).map((x) => fmtValue(x, el, defs, depth + 1));
    return `[${shown.join(", ")}${value.length > 6 ? `, …${value.length - 6} more` : ""}]`;
  }
  if (typeof value === "object") {
    const def = ty?.v === K.Named && defs ? defs.get(specIdKey(ty.named)) : undefined;
    const o = value as Record<string, unknown>;
    // Unions decode as { case, value } style objects; enums as names or numbers.
    if (def?.enum_def && typeof o !== "object") return String(o);
    if (def?.union_def || ("case" in o && Object.keys(o).length <= 2)) {
      const name = o.case ?? o.tag ?? o.name;
      const inner = o.value ?? o.fields;
      return inner === undefined || inner === null ? String(name) : `${String(name)}(${fmtValue(inner, undefined, defs, depth + 1)})`;
    }
    const fields = def?.struct_def?.fields as { name: string; ty: Ty }[] | undefined;
    const keys = Object.keys(o);
    const parts = keys.slice(0, 6).map((k) => `${k}: ${fmtValue(o[k], fields?.find((f) => f.name === k)?.ty, defs, depth + 1)}`);
    return clip(`{ ${parts.join(", ")}${keys.length > 6 ? ", …" : ""} }`);
  }
  return String(value);
}

/** JSON-safe copy of anything the SDK returns (bigint → string, bytes → hex). */
export function plain(v: unknown): unknown {
  return JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x instanceof Uint8Array ? toHex0x(x) : x)) ?? "null");
}

export function isAddressTy(ty: Ty) {
  return ty?.v === K.Address;
}
