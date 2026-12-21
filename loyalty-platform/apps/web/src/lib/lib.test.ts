import { test } from "node:test";
import assert from "node:assert/strict";
import { previewPoints, parseMad } from "./loyalty.ts";
import { toCsv } from "./csv.ts";
import { errorCode } from "./errors.ts";

const rule = { madPerPoint: 10, pointsPerStep: 1, minPurchaseMad: 20, maxPointsPerTxn: 5000 };

test("default rule: 80 MAD = 8 points", () => assert.equal(previewPoints(80, rule), 8));
test("floors partial steps", () => assert.equal(previewPoints(89.99, rule), 8));
test("below minimum gives 0", () => assert.equal(previewPoints(15, rule), 0));
test("multiplier and bonus", () => assert.equal(previewPoints(100, rule, 2, 5), 25));
test("cap per transaction", () => assert.equal(previewPoints(1_000_000, rule), 5000));
test("parses French decimal comma", () => assert.equal(parseMad("80,50"), 80.5));
test("rejects 3 decimals and garbage", () => {
  assert.equal(parseMad("80.555"), null);
  assert.equal(parseMad("abc"), null);
  assert.equal(parseMad("-5"), null);
});
test("csv escapes and blocks formulas", () => {
  const csv = toCsv([{ a: '=HYPERLINK("x")', b: "x,y", c: -12 }]);
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('"x,y"'));
  assert.ok(csv.endsWith(",-12"));
});
test("extracts DB error codes", () => {
  assert.equal(errorCode({ message: "DUPLICATE_SUSPECTED" }), "DUPLICATE_SUSPECTED");
  assert.equal(errorCode({ message: "permission denied for table customers" }), "FORBIDDEN");
  assert.equal(errorCode(new Error("boom")), "UNKNOWN");
});
