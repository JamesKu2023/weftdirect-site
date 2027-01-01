/* WeftDirect wholesale quote calculator — multi-SKU quantity and weight totals. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.WeftDirectQuoteCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LACE_TYPES = { lace: true, closure: true, frontal: true };

  function num(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  function isLace(row) {
    var type = String((row && row.productType) || "").toLowerCase();
    return Boolean(LACE_TYPES[type] || type.indexOf("lace") !== -1 || type.indexOf("closure") !== -1 || type.indexOf("frontal") !== -1);
  }

  function lineTotals(row) {
    var pieces = Math.max(0, num(row && row.pieces));
    var gramsPerPiece = Math.max(0, num(row && row.gramsPerPiece));
    var lace = isLace(row);
    var grams = lace ? 0 : pieces * gramsPerPiece;
    return {
      productType: (row && row.productType) || "",
      construction: (row && row.construction) || "",
      grade: (row && row.grade) || "",
      length: (row && row.length) || "",
      texture: (row && row.texture) || "",
      color: (row && row.color) || "",
      pieces: pieces,
      gramsPerPiece: gramsPerPiece,
      packaging: (row && row.packaging) || "",
      lace: lace,
      grams: grams,
      kilograms: grams / 1000
    };
  }

  function aggregate(rows) {
    var lines = [];
    var hairPieces = 0;
    var lacePieces = 0;
    var totalGrams = 0;
    var list = Array.isArray(rows) ? rows : [];
    for (var i = 0; i < list.length; i++) {
      var line = lineTotals(list[i]);
      lines.push(line);
      if (line.lace) lacePieces += line.pieces;
      else {
        hairPieces += line.pieces;
        totalGrams += line.grams;
      }
    }
    return {
      lines: lines,
      hairPieces: hairPieces,
      lacePieces: lacePieces,
      totalPieces: hairPieces + lacePieces,
      totalGrams: totalGrams,
      kilograms: totalGrams / 1000,
      ounces: totalGrams / 28.35
    };
  }

  function formatSummary(result) {
    var lines = ["WeftDirect wholesale quote calculator"];
    for (var i = 0; i < result.lines.length; i++) {
      var row = result.lines[i];
      var bits = [
        row.productType || "Product",
        row.construction,
        row.grade,
        row.length,
        row.texture,
        row.color,
        row.pieces + (row.lace ? " lace pieces" : " pieces")
      ].filter(Boolean);
      if (!row.lace && row.gramsPerPiece) bits.push(row.gramsPerPiece + " g each");
      if (!row.lace) bits.push(row.grams + " g");
      if (row.packaging) bits.push(row.packaging);
      lines.push((i + 1) + ". " + bits.join(" · "));
    }
    lines.push("Hair pieces: " + result.hairPieces);
    lines.push("Lace pieces: " + result.lacePieces);
    lines.push("Hair weight: " + result.totalGrams + " g (" + result.kilograms + " kg)");
    lines.push("This calculator prepares wholesale quantities for a written quote. Hair prices, sample charges, minimums and shipping are confirmed for each order.");
    return lines.join("\n");
  }

  return {
    isLace: isLace,
    lineTotals: lineTotals,
    aggregate: aggregate,
    formatSummary: formatSummary
  };
});
