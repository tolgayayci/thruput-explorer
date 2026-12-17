// Base58 ↔ Thruput "Z…" StrKey, the same encoding as @thruputchain/client addressToStrkey.
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const VERSION = 200;

export function fromBase58(s: string): Uint8Array | null {
  let n = 0n;
  for (const ch of s) {
    const i = B58.indexOf(ch);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  const out: number[] = [];
  while (n > 0n) { out.unshift(Number(n & 255n)); n >>= 8n; }
  for (const ch of s) { if (ch === "1") out.unshift(0); else break; }
  return Uint8Array.from(out);
}

export function toBase58(b: Uint8Array): string {
  let n = 0n;
  for (const x of b) n = (n << 8n) | BigInt(x);
  let s = "";
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const x of b) { if (x === 0) s = "1" + s; else break; }
  return s;
}

function crc16(bytes: Uint8Array) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc;
}

function b32(bytes: Uint8Array) {
  let bits = 0, value = 0, out = "";
  for (const x of bytes) {
    value = (value << 8) | x; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function unb32(s: string): Uint8Array | null {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of s) {
    const i = B32.indexOf(ch);
    if (i < 0) return null;
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Uint8Array.from(out);
}

const memo = new Map<string, string | null>();
/** Base58 address → Z StrKey; null when the input is not 32 bytes. */
export function toStrkey(addr: string): string | null {
  if (memo.has(addr)) return memo.get(addr)!;
  const raw = fromBase58(addr);
  let out: string | null = null;
  if (raw && raw.length === 32) {
    const enc = new Uint8Array(35);
    enc[0] = VERSION; enc.set(raw, 1);
    const c = crc16(enc.subarray(0, 33));
    enc[33] = c & 255; enc[34] = c >>> 8;
    out = b32(enc);
  }
  if (memo.size > 5000) memo.clear();
  memo.set(addr, out);
  return out;
}

/** Z StrKey → base58, or null when the checksum or version does not match. */
export function fromStrkey(s: string): string | null {
  if (!/^Z[A-Z2-7]{55}$/.test(s)) return null;
  const d = unb32(s);
  if (!d || d.length !== 35 || d[0] !== VERSION) return null;
  if (crc16(d.subarray(0, 33)) !== (d[33]! | (d[34]! << 8))) return null;
  return toBase58(d.subarray(1, 33));
}
