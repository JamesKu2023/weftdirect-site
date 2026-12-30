"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const calc = require("../assets/bundle-calculator.js");

function baseInput(overrides) {
  return Object.assign(
    {
      texture: "body-wave",
      lengths: [18],
      lace: "5x5",
      fullness: "full",
      buyerType: "single",
      heads: 1
    },
    overrides || {}
  );
}

describe("bundle calculation", function () {
  it("recommends 3 bundles for an 18 inch body wave sew-in with a 5x5 closure", function () {
    const result = calc.calculate(baseInput());
    assert.equal(result.ok, true);
    assert.equal(result.bundlesPerHead, 3);
    assert.equal(result.totalBundles, 3);
    assert.equal(result.totalGrams, 300);
    assert.equal(result.gramsPerHead, 300);
  });

  it("adds one bundle for straight hair versus body wave at the same length", function () {
    const wavy = calc.calculate(baseInput({ texture: "body-wave", lengths: [20] }));
    const straight = calc.calculate(baseInput({ texture: "straight", lengths: [20] }));
    assert.equal(straight.bundlesPerHead, wavy.bundlesPerHead + 1);
  });

  it("adds one bundle for a leave-out install versus a closure", function () {
    const closure = calc.calculate(baseInput({ lace: "5x5" }));
    const leaveOut = calc.calculate(baseInput({ lace: "none" }));
    assert.equal(leaveOut.bundlesPerHead, closure.bundlesPerHead + 1);
  });

  it("treats 4x4, 5x5, 13x4 and 13x6 as the same bundle baseline", function () {
    const counts = ["4x4", "5x5", "13x4", "13x6"].map(function (lace) {
      return calc.calculate(baseInput({ lace: lace })).bundlesPerHead;
    });
    assert.deepEqual(counts, [3, 3, 3, 3]);
  });

  it("reduces natural fullness and increases extra full, within the clamp", function () {
    const natural = calc.calculate(baseInput({ fullness: "natural" }));
    const full = calc.calculate(baseInput({ fullness: "full" }));
    const extra = calc.calculate(baseInput({ fullness: "extra" }));
    assert.equal(natural.bundlesPerHead, 2);
    assert.equal(full.bundlesPerHead, 3);
    assert.equal(extra.bundlesPerHead, 4);
  });

  it("uses the longest mixed length to set the bundle count", function () {
    const mixed = calc.calculate(baseInput({ lengths: [18, 20, 22] }));
    const longestOnly = calc.calculate(baseInput({ lengths: [22] }));
    assert.equal(mixed.bundlesPerHead, longestOnly.bundlesPerHead);
    assert.equal(mixed.longestLength, 22);
    assert.equal(mixed.lengthLabel, '18"/20"/22"');
  });

  it("splits mixed-length bundles across the selected lengths", function () {
    const three = calc.distributeBundles([18, 20, 22], 3);
    assert.deepEqual(three, [
      { length: 18, bundles: 1 },
      { length: 20, bundles: 1 },
      { length: 22, bundles: 1 }
    ]);

    const four = calc.distributeBundles([18, 20, 22], 4);
    assert.deepEqual(four, [
      { length: 18, bundles: 1 },
      { length: 20, bundles: 1 },
      { length: 22, bundles: 2 }
    ]);
  });

  it("assigns leftover mixed-length bundles to the longest lengths first when count is short", function () {
    const rows = calc.distributeBundles([16, 18, 20, 22], 2);
    assert.deepEqual(rows, [
      { length: 20, bundles: 1 },
      { length: 22, bundles: 1 }
    ]);
  });

  it("multiplies wholesale restock totals by the number of heads", function () {
    const result = calc.calculate(
      baseInput({ buyerType: "wholesale", heads: 10, lengths: [18, 20, 22] })
    );
    assert.equal(result.heads, 10);
    assert.equal(result.bundlesPerHead, 3);
    assert.equal(result.totalBundles, 30);
    assert.equal(result.totalGrams, 3000);
    assert.match(result.breakdownText, /10 total/);
  });

  it("clamps wholesale heads to a practical planning range", function () {
    const low = calc.calculate(baseInput({ buyerType: "wholesale", heads: 0 }));
    const high = calc.calculate(baseInput({ buyerType: "wholesale", heads: 999 }));
    assert.equal(low.heads, 1);
    assert.equal(high.heads, 200);
  });

  it("keeps per-head recommendations between 2 and 6 bundles", function () {
    const minCase = calc.calculate(
      baseInput({ texture: "kinky-curly", lengths: [10], lace: "5x5", fullness: "natural" })
    );
    const maxCase = calc.calculate(
      baseInput({ texture: "straight", lengths: [30], lace: "none", fullness: "extra" })
    );
    assert.equal(minCase.bundlesPerHead, 2);
    assert.equal(maxCase.bundlesPerHead, 6);
  });

  it("uses longer lengths as the base bundle count increases", function () {
    assert.equal(calc.calculate(baseInput({ lengths: [12] })).bundlesPerHead, 2);
    assert.equal(calc.calculate(baseInput({ lengths: [16] })).bundlesPerHead, 3);
    assert.equal(calc.calculate(baseInput({ lengths: [24] })).bundlesPerHead, 4);
    assert.equal(calc.calculate(baseInput({ lengths: [30] })).bundlesPerHead, 5);
  });

  it("rejects missing texture, lace, fullness or lengths", function () {
    assert.equal(calc.calculate(baseInput({ texture: "" })).ok, false);
    assert.equal(calc.calculate(baseInput({ lace: "6x6" })).ok, false);
    assert.equal(calc.calculate(baseInput({ fullness: "mega" })).ok, false);
    assert.equal(calc.calculate(baseInput({ lengths: [] })).ok, false);
    assert.equal(calc.calculate(baseInput({ lengths: [9, 32] })).ok, false);
  });

  it("ignores duplicate and unsorted mixed lengths", function () {
    const result = calc.calculate(baseInput({ lengths: [22, 18, 18, 20] }));
    assert.deepEqual(result.lengths, [18, 20, 22]);
  });
});

describe("chart helper", function () {
  it("matches the calculator for the published full 5x5 chart cells", function () {
    assert.equal(calc.chartBundles("body-wave", 18, "5x5", "full"), 3);
    assert.equal(calc.chartBundles("straight", 18, "5x5", "full"), 4);
    assert.equal(calc.chartBundles("straight", 30, "5x5", "full"), 6);
    assert.equal(calc.chartBundles("deep-wave", 24, "5x5", "full"), 4);
  });
});

describe("quote URL", function () {
  it("passes weft product, texture, lengths and bundle count to the on-site quote form", function () {
    const result = calc.calculate(
      baseInput({
        texture: "loose-wave",
        lengths: [18, 20, 22],
        lace: "13x4",
        fullness: "extra",
        buyerType: "wholesale",
        heads: 5
      })
    );
    const url = new URL(result.quoteUrl, "https://weftdirect.com");
    assert.equal(url.origin + url.pathname, "https://weftdirect.com/quote/");
    assert.equal(url.searchParams.get("product"), "wefts");
    assert.equal(url.searchParams.get("line"), "weft-bundles");
    assert.equal(url.searchParams.get("texture"), "Loose wave");
    assert.equal(url.searchParams.get("lengths"), '18"/20"/22"');
    assert.equal(url.searchParams.get("bundles"), String(result.totalBundles));
    assert.equal(url.searchParams.get("heads"), "5");
    assert.equal(url.searchParams.get("qty"), result.totalBundles + " bundles");
    assert.match(url.searchParams.get("summary"), /Exact wholesale specs and quotes are confirmed in writing per order/);
    assert.match(result.specsText, /Exact wholesale specs and quotes are confirmed in writing per order/);
  });
});
