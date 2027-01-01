"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const quote = require("../assets/quote-calculator.js");
const calc = require("../assets/bundle-calculator.js");

describe("quote calculator aggregation", function () {
  it("totals hair pieces and grams across SKU rows", function () {
    const result = quote.aggregate([
      { productType: "bundles", pieces: 20, gramsPerPiece: 100 },
      { productType: "wefts", pieces: 10, gramsPerPiece: 50 }
    ]);
    assert.equal(result.hairPieces, 30);
    assert.equal(result.lacePieces, 0);
    assert.equal(result.totalGrams, 2500);
    assert.equal(result.kilograms, 2.5);
  });

  it("counts lace pieces separately without converting them to hair weight", function () {
    const result = quote.aggregate([
      { productType: "bundles", pieces: 20, gramsPerPiece: 100 },
      { productType: "wefts", pieces: 10, gramsPerPiece: 50 },
      { productType: "lace", pieces: 5, gramsPerPiece: 80 }
    ]);
    assert.equal(result.hairPieces, 30);
    assert.equal(result.lacePieces, 5);
    assert.equal(result.totalGrams, 2500);
  });
});

describe("weft weight helpers", function () {
  it("keeps the default 100 g planning weight", function () {
    const converted = calc.convertWeftWeight(30, "");
    assert.equal(converted.ok, true);
    assert.equal(converted.totalGrams, 3000);
    assert.equal(converted.kilograms, 3);
  });

  it("converts a custom grams-per-piece value and rounds reverse piece counts up", function () {
    const converted = calc.convertWeftWeight(10, 85);
    assert.equal(converted.totalGrams, 850);
    const reverse = calc.piecesForTargetWeight(1000, 85);
    assert.equal(reverse.ok, true);
    assert.equal(reverse.pieces, 12);
  });

  it("uses a custom grams-per-bundle value in the sew-in calculator", function () {
    const result = calc.calculate({
      texture: "body-wave",
      lengths: [18],
      lace: "5x5",
      fullness: "full",
      buyerType: "single",
      heads: 1,
      gramsPerBundle: 80
    });
    assert.equal(result.ok, true);
    assert.equal(result.totalBundles, 3);
    assert.equal(result.gramsPerBundle, 80);
    assert.equal(result.totalGrams, 240);
  });
});
