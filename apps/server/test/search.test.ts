import { test } from "node:test";
import assert from "node:assert/strict";
import { search, type Ctx } from "../src/api.ts";

const seen = new Map([["BfyfPC7UxDL9XkhNiK8GgFib9fJXdikpohidqyEaF1uQ", { address: "BfyfPC7UxDL9XkhNiK8GgFib9fJXdikpohidqyEaF1uQ", name: "Fibonacci", kind: "contract", calls: 12, lastHeight: "10", methods: { compute: 12 } }]]);
const ctx = { follower: { tip: 1000n, seen, stats: () => ({ blockTime: 2 }) }, chain: {} as any, cfg: {} as any } as unknown as Ctx;
const q = (s: string) => search(ctx, new URL("http://x/api/search?q=" + encodeURIComponent(s)));

test("empty query returns nothing", async () => {
  assert.deepEqual((await q("  ")).results, []);
});

test("future block heights say when they arrive", async () => {
  const r = await q("#1,030");
  assert.equal(r.kind, "Block height");
  assert.equal(r.tone, "warn");
  assert.equal(r.results[0]!.href, "/block/1030");
  assert.match(r.results[0]!.sub, /about 1 min from now/);
});

test("0x input is explained, not silently failed", async () => {
  const r = await q("0xdeadbeef");
  assert.equal(r.kind, "Hex");
  assert.equal(r.tone, "bad");
  assert.match(r.hint, /no 0x/);
});

test("partial and broken StrKeys get a precise hint", async () => {
  assert.match((await q("ZBN2ATUVP2")).hint, /Keep typing.*10 so far/);
  const bad = await q("ZBN2ATUVP2QNKXJWDHE37WMJ4I56WMNVQM4LUBEQLZTGULHJMES5SENG");
  assert.equal(bad.tone, "bad");
  assert.match(bad.hint, /Checksum/);
});

test("short Base58 is flagged as incomplete", async () => {
  const r = await q("7AfsrXdnV74SJDe7JyXHHvMTHhRiKCWAQyXhEUD");
  assert.equal(r.tone, "bad");
  assert.match(r.hint, /32 bytes/);
});

test("names match contracts and methods seen recently", async () => {
  const r = await q("fibo");
  assert.equal(r.kind, "Name");
  assert.equal(r.results[0]!.title, "Fibonacci");
  assert.equal(r.results[0]!.href, "/address/BfyfPC7UxDL9XkhNiK8GgFib9fJXdikpohidqyEaF1uQ");
  assert.equal((await q("compute")).results.length, 1);
  assert.equal((await q("nothing_here")).results.length, 0);
});
