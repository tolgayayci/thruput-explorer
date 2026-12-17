import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtValue, typeName, plain } from "../src/values.ts";
import { amountText, sentence, type CallView, type EventView } from "../src/tx.ts";
import { Lru } from "../src/lru.ts";

test("type names follow the spec kinds", () => {
  assert.equal(typeName({ v: 7 }), "i128");
  assert.equal(typeName({ v: 11, option_inner: { v: 10 } }), "Option<address>");
  assert.equal(typeName({ v: 12, vector: { element: { v: 2 } } }), "Vec<u32>");
  assert.equal(typeName({ v: 13, tuple: [{ v: 1 }, { v: 8 }] }), "(bool, string)");
  assert.equal(typeName(undefined), "?");
});

test("values render as short text", () => {
  assert.equal(fmtValue(55n, { v: 4 }), "55");
  assert.equal(fmtValue(null), "None");
  assert.equal(fmtValue(true), "true");
  assert.equal(fmtValue(new Uint8Array(32).fill(0), { v: 10 }), "11111111111111111111111111111111");
  assert.equal(fmtValue(new Uint8Array([1, 2]), { v: 9 }), "0x0102");
  assert.equal(fmtValue([1n, 2n, 3n, 4n, 5n, 6n, 7n, 8n]), "[1, 2, 3, 4, 5, 6, …2 more]");
  assert.equal(fmtValue({ case: "signedToken", value: null }), "signedToken");
  assert.equal(fmtValue({ a: 1n, b: "x" }), '{ a: 1, b: "x" }');
  assert.ok(fmtValue("y".repeat(500)).length <= 82);
});

test("plain() makes SDK values JSON-safe", () => {
  assert.deepEqual(plain({ n: 1n, b: new Uint8Array([255]) }), { n: "1", b: "0xff" });
});

test("token amounts are exact at any size", () => {
  assert.equal(amountText(1n, 7), "0.0000001");
  assert.equal(amountText(9_999_985_877n, 7), "999.9985877");
  assert.equal(amountText(125_000_000n, 6), "125");
  assert.equal(amountText(10n ** 30n + 5n * 10n ** 17n, 18), "1,000,000,000,000.5");
  assert.equal(amountText(-15n, 1), "-1.5");
  assert.equal(amountText(0n, 7), "0");
});

const call = (o: Partial<CallView>): CallView => ({ target: "BfyfPC7UxDL9XkhNiK8GgFib9fJXdikpohidqyEaF1uQ", targetName: null, targetKind: "contract", iface: null, method: null, selector: "0x00000000", gasLimit: "0", args: [], returns: null, decoded: false, note: null, ...o });
const transfer = (amount: string, symbol: string): EventView => ({ index: 0, address: "x", contractName: null, name: "Transfer", fields: [], topics: [], data: "", token: { kind: "transfer", from: "AAAAAAAAAAAAAAAAAAAAAA", to: "CfE36kzJ1s9sM8U1E92DrcLhcadshKYfeL9ZSFrKhTTp", amount, symbol } });

test("plain sentences are generic, from decoded data", () => {
  const fib = call({ targetName: "Fibonacci", method: "compute", decoded: true, args: [{ name: "n", type: "u32", value: "10" }], returns: "55" });
  assert.deepEqual(sentence([fib], [], 0, true, null), { text: "Fibonacci.compute(10) → 55", category: "call" });
  assert.deepEqual(sentence([fib], [], 0, false, null), { text: "Tried Fibonacci.compute(10)", category: "failed" });
  assert.equal(sentence([fib, fib, fib], [], 0, true, null).text, "Fibonacci.compute(10) → 55 (+2 more calls)");

  const send = call({ targetKind: "native-token", method: "transfer", decoded: true });
  assert.deepEqual(sentence([send], [transfer("1", "native tokens")], 0, true, null), { text: "Sent 1 native token to CfE36k…hTTp", category: "transfer" });
  assert.equal(sentence([send], [transfer("2.5", "native tokens")], 0, true, null).text, "Sent 2.5 native tokens to CfE36k…hTTp");
  const mint = call({ targetKind: "token", method: "mint", decoded: true });
  assert.equal(sentence([mint], [transfer("1,000", "tUSD")], 0, true, null).text, "Minted 1,000 tUSD to CfE36k…hTTp");

  const deploy = call({ targetKind: "account", method: "deploy", decoded: true });
  assert.deepEqual(sentence([deploy], [], 1, true, { address: "Vd6TmjfMbZnF49jnRPHTNVPv9d7C3sQ8cYsUJv1fzvD", name: "tUSD" }), { text: "Deployed tUSD at Vd6Tmj…fzvD", category: "deploy" });
  assert.equal(sentence([deploy], [], 1, false, null).text, "Tried to deploy a contract");

  assert.equal(sentence([call({ selector: "0xdeadbeefcafe" })], [], 0, true, null).text, "Called BfyfPC…F1uQ (0xdeadbeef)");
  assert.equal(sentence([], [], 0, true, null).text, "Transaction");
});

test("LRU evicts the least recently used entry and honours TTL", async () => {
  const l = new Lru<string, number>(2);
  l.set("a", 1); l.set("b", 2); l.get("a"); l.set("c", 3);
  assert.equal(l.get("b"), undefined);
  assert.equal(l.get("a"), 1);
  const t = new Lru<string, number>(5, 20);
  t.set("x", 1);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(t.get("x"), undefined);
});
