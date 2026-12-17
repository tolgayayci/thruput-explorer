import { test } from "node:test";
import assert from "node:assert/strict";
import { toStrkey, fromStrkey, fromBase58, toBase58 } from "./strkey.ts";
import { units, short, ago, utc, fmtInt } from "./format.ts";

const B58 = "7AfsrXdnV74SJDe7JyXHHvMTHhRiKCWAQyXhEUDfVWrk";
const ZK = "ZBN2ATUVP2QNKXJWDHE37WMJ4I56WMNVQM4LUBEQLZTGULHJMES5SENH"; // from @thruputchain/client addressToStrkey

test("StrKey matches the SDK encoding both ways", () => {
  assert.equal(toStrkey(B58), ZK);
  assert.equal(fromStrkey(ZK), B58);
  assert.equal(toBase58(fromBase58(B58)!), B58);
  assert.equal(toStrkey("11111111111111111111111111111112")?.length, 56);
});

test("StrKey rejects bad checksums and short input", () => {
  assert.equal(fromStrkey(ZK.slice(0, -1) + "G"), null);
  assert.equal(toStrkey(B58.slice(0, 39)), null);
  assert.equal(fromBase58("0OIl"), null);
});

test("formatting", () => {
  assert.equal(units("9999985877", 7), "999.9985877");
  assert.equal(units("1", 7), "0.0000001");
  assert.equal(units(10n ** 30n, 18), "1,000,000,000,000");
  assert.equal(units("-15", 1), "-1.5");
  assert.equal(short(B58), "7AfsrX…VWrk");
  assert.equal(fmtInt("1296087"), "1,296,087");
  assert.equal(ago(0), "genesis");
  assert.equal(ago(1000_000_000_000, 1000_000_120_000), "2 mins ago");
  assert.equal(utc(1797439733316), "Dec 16, 2026 16:48:53.316 UTC");
});
