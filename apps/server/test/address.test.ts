import { test } from "node:test";
import assert from "node:assert/strict";
import { normAddress, strkey } from "../src/chain.ts";

const B58 = "7AfsrXdnV74SJDe7JyXHHvMTHhRiKCWAQyXhEUDfVWrk";
const ZK = "ZBN2ATUVP2QNKXJWDHE37WMJ4I56WMNVQM4LUBEQLZTGULHJMES5SENH";

test("Base58 and StrKey are the same account", () => {
  assert.equal(strkey(B58), ZK);
  assert.equal(normAddress(ZK), B58);
  assert.equal(normAddress(` ${B58} `), B58);
});

test("native token address round-trips", () => {
  const n = "11111111111111111111111111111112";
  assert.equal(normAddress(n), n);
  assert.equal(normAddress(strkey(n)!), n);
});

test("rejects bad checksums, wrong lengths and other formats", () => {
  const bad = ZK.slice(0, -1) + (ZK.endsWith("H") ? "G" : "H");
  assert.equal(normAddress(bad), null);
  assert.equal(normAddress(ZK.slice(0, 40)), null);
  assert.equal(normAddress("0xdeadbeef"), null);
  assert.equal(normAddress("abc"), null);
  assert.equal(normAddress(B58 + "1111"), null);
  assert.equal(strkey("not-base58"), null);
});

test("truncated Base58 (fewer than 32 bytes) is not an address", () => {
  assert.equal(normAddress(B58.slice(0, 39)), null);
  assert.equal(strkey(B58.slice(0, 39)), null);
});
