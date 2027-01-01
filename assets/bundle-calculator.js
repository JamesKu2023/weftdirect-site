/* WeftDirect Hair Bundle & Weft Calculator — shared logic for the page and unit tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.WeftDirectBundleCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var GRAMS_PER_BUNDLE = 100;
  var MIN_BUNDLES_PER_HEAD = 2;
  var MAX_BUNDLES_PER_HEAD = 6;
  var MIN_LENGTH = 10;
  var MAX_LENGTH = 30;
  var MAX_HEADS = 200;
  var QUOTE_BASE = "/quote/";

  var LENGTHS = [10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30];

  var TEXTURES = {
    straight: { id: "straight", label: "Straight", quoteLabel: "Straight", adjust: 1 },
    "body-wave": { id: "body-wave", label: "Body Wave", quoteLabel: "Body wave", adjust: 0 },
    "loose-wave": { id: "loose-wave", label: "Loose Wave", quoteLabel: "Loose wave", adjust: 0 },
    "deep-wave": { id: "deep-wave", label: "Deep Wave", quoteLabel: "Deep wave", adjust: 0 },
    curly: { id: "curly", label: "Curly", quoteLabel: "Curly", adjust: 0 },
    "kinky-curly": { id: "kinky-curly", label: "Kinky Curly", quoteLabel: "Kinky curly", adjust: 0 }
  };

  var LACE = {
    none: { id: "none", label: "None (Leave-out)", quoteLabel: "Leave-out / no lace piece", adjust: 1 },
    "4x4": { id: "4x4", label: "4x4 Closure", quoteLabel: "4x4 closure", adjust: 0 },
    "5x5": { id: "5x5", label: "5x5 Closure", quoteLabel: "5x5 closure", adjust: 0 },
    "13x4": { id: "13x4", label: "13x4 Frontal", quoteLabel: "13x4 frontal", adjust: 0 },
    "13x6": { id: "13x6", label: "13x6 Frontal", quoteLabel: "13x6 frontal", adjust: 0 }
  };

  var FULLNESS = {
    natural: { id: "natural", label: "Natural", adjust: -1 },
    full: { id: "full", label: "Full (Standard)", adjust: 0 },
    extra: { id: "extra", label: "Extra Full", adjust: 1 }
  };

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function isEvenLength(n) {
    return LENGTHS.indexOf(n) !== -1;
  }

  function uniqueSortedLengths(lengths) {
    var seen = {};
    var out = [];
    for (var i = 0; i < lengths.length; i++) {
      var n = Number(lengths[i]);
      if (!isEvenLength(n) || seen[n]) continue;
      seen[n] = true;
      out.push(n);
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function baseBundlesForLength(lengthInches) {
    if (lengthInches <= 12) return 2;
    if (lengthInches <= 22) return 3;
    if (lengthInches <= 28) return 4;
    return 5;
  }

  function formatInches(n) {
    return n + '"';
  }

  function formatLengthList(lengths) {
    return lengths.map(formatInches).join("/");
  }

  function distributeBundles(lengths, bundleCount) {
    var sorted = uniqueSortedLengths(lengths);
    var rows = [];
    var i;
    if (!sorted.length || bundleCount < 1) return rows;

    if (sorted.length === 1) {
      return [{ length: sorted[0], bundles: bundleCount }];
    }

    var counts = {};
    for (i = 0; i < sorted.length; i++) counts[sorted[i]] = 0;

    if (bundleCount < sorted.length) {
      for (i = 0; i < bundleCount; i++) {
        counts[sorted[sorted.length - 1 - i]] = 1;
      }
    } else {
      for (i = 0; i < sorted.length; i++) counts[sorted[i]] = 1;
      var remaining = bundleCount - sorted.length;
      var cursor = sorted.length - 1;
      while (remaining > 0) {
        counts[sorted[cursor]] += 1;
        remaining -= 1;
        cursor = cursor === 0 ? sorted.length - 1 : cursor - 1;
      }
    }

    for (i = 0; i < sorted.length; i++) {
      if (counts[sorted[i]] > 0) {
        rows.push({ length: sorted[i], bundles: counts[sorted[i]] });
      }
    }
    return rows;
  }

  function formatBreakdown(rows, heads) {
    var parts = [];
    for (var i = 0; i < rows.length; i++) {
      var perHead = rows[i].bundles;
      var total = perHead * heads;
      var label = formatInches(rows[i].length);
      if (heads === 1) {
        parts.push(perHead + " × " + label);
      } else {
        parts.push(perHead + " × " + label + " per head (" + total + " total)");
      }
    }
    return parts.join("; ");
  }

  function parseHeads(buyerType, headsInput) {
    if (buyerType !== "wholesale") return 1;
    var n = parseInt(headsInput, 10);
    if (!isFinite(n) || n < 1) n = 1;
    return clamp(n, 1, MAX_HEADS);
  }

  function parseGramsPerBundle(value) {
    if (value === undefined || value === null || value === "") return GRAMS_PER_BUNDLE;
    var n = Number(value);
    if (!isFinite(n) || n <= 0) return GRAMS_PER_BUNDLE;
    return n;
  }

  function gramsToKilograms(grams) {
    return Number(grams) / 1000;
  }

  function gramsToOunces(grams) {
    return Number(grams) / 28.35;
  }

  function piecesForTargetWeight(targetGrams, gramsPerPiece) {
    var target = Number(targetGrams);
    var per = Number(gramsPerPiece);
    if (!isFinite(target) || !isFinite(per) || per <= 0 || target < 0) {
      return { ok: false, errors: ["Enter a target weight and a weight per piece greater than 0."] };
    }
    var pieces = Math.ceil(target / per);
    return {
      ok: true,
      pieces: pieces,
      gramsPerPiece: per,
      targetGrams: target,
      totalGrams: pieces * per,
      kilograms: gramsToKilograms(pieces * per),
      ounces: gramsToOunces(pieces * per)
    };
  }

  function convertWeftWeight(quantity, gramsPerPiece) {
    var qty = Number(quantity);
    var per = parseGramsPerBundle(gramsPerPiece);
    if (!isFinite(qty) || qty < 0) {
      return { ok: false, errors: ["Enter a piece quantity of 0 or more."] };
    }
    var totalGrams = qty * per;
    return {
      ok: true,
      quantity: qty,
      gramsPerPiece: per,
      totalGrams: totalGrams,
      kilograms: gramsToKilograms(totalGrams),
      ounces: gramsToOunces(totalGrams)
    };
  }

  function calculate(input) {
    var errors = [];
    var texture = TEXTURES[input && input.texture];
    var lace = LACE[input && input.lace];
    var fullness = FULLNESS[input && input.fullness];
    var lengths = uniqueSortedLengths((input && input.lengths) || []);
    var buyerType = input && input.buyerType === "wholesale" ? "wholesale" : "single";
    var heads = parseHeads(buyerType, input && input.heads);
    var gramsPerBundle = parseGramsPerBundle(input && input.gramsPerBundle);

    if (!texture) errors.push("Choose a hair texture.");
    if (!lace) errors.push("Choose a lace piece, or leave-out.");
    if (!fullness) errors.push("Choose a fullness preference.");
    if (!lengths.length) errors.push("Choose at least one length from 10\" to 30\".");

    if (errors.length) {
      return { ok: false, errors: errors };
    }

    var longest = lengths[lengths.length - 1];
    var raw = baseBundlesForLength(longest) + texture.adjust + lace.adjust + fullness.adjust;
    var bundlesPerHead = clamp(raw, MIN_BUNDLES_PER_HEAD, MAX_BUNDLES_PER_HEAD);
    var totalBundles = bundlesPerHead * heads;
    var gramsPerHead = bundlesPerHead * gramsPerBundle;
    var totalGrams = totalBundles * gramsPerBundle;
    var breakdown = distributeBundles(lengths, bundlesPerHead);

    var result = {
      ok: true,
      texture: texture,
      lace: lace,
      fullness: fullness,
      lengths: lengths,
      longestLength: longest,
      buyerType: buyerType,
      heads: heads,
      bundlesPerHead: bundlesPerHead,
      totalBundles: totalBundles,
      gramsPerBundle: gramsPerBundle,
      gramsPerHead: gramsPerHead,
      totalGrams: totalGrams,
      breakdown: breakdown,
      breakdownText: formatBreakdown(breakdown, heads),
      lengthLabel: formatLengthList(lengths),
      notes: [
        "Estimate uses a planning weight of " + gramsPerBundle + " g per bundle. Packed weight is confirmed in writing for each order.",
        "Exact wholesale specifications and quotes are confirmed in writing per order."
      ]
    };
    result.quoteUrl = buildQuoteUrl(result);
    result.specsText = buildSpecsText(result);
    return result;
  }

  function chartBundles(textureId, lengthInches, laceId, fullnessId) {
    var result = calculate({
      texture: textureId,
      lengths: [lengthInches],
      lace: laceId || "5x5",
      fullness: fullnessId || "full",
      buyerType: "single",
      heads: 1
    });
    return result.ok ? result.bundlesPerHead : null;
  }

  function buildQuoteUrl(result) {
    var params = [
      "product=wefts",
      "line=weft-bundles",
      "texture=" + encodeURIComponent(result.texture.quoteLabel),
      "lengths=" + encodeURIComponent(result.lengthLabel),
      "bundles=" + encodeURIComponent(String(result.totalBundles)),
      "bundlesPerHead=" + encodeURIComponent(String(result.bundlesPerHead)),
      "heads=" + encodeURIComponent(String(result.heads)),
      "lace=" + encodeURIComponent(result.lace.id),
      "fullness=" + encodeURIComponent(result.fullness.id),
      "grams=" + encodeURIComponent(String(result.totalGrams)),
      "qty=" + encodeURIComponent(String(result.totalBundles) + " bundles"),
      "summary=" + encodeURIComponent(buildSpecsText(result))
    ];
    return QUOTE_BASE + "?" + params.join("&");
  }

  function buildSpecsText(result) {
    return [
      "WeftDirect bundle calculator specs",
      "Texture: " + result.texture.label,
      "Lengths: " + result.lengthLabel,
      "Lace piece: " + result.lace.label,
      "Fullness: " + result.fullness.label,
      "Buyer type: " + (result.buyerType === "wholesale" ? "Wholesale / salon restock" : "Single install"),
      "Heads / sets: " + result.heads,
      "Bundles per head: " + result.bundlesPerHead,
      "Total bundles: " + result.totalBundles,
      "Estimated weight: " + result.totalGrams + " g (planning weight " + result.gramsPerBundle + " g per bundle)",
      "Suggested length breakdown: " + result.breakdownText,
      "Exact wholesale specs and quotes are confirmed in writing per order."
    ].join("\n");
  }

  return {
    GRAMS_PER_BUNDLE: GRAMS_PER_BUNDLE,
    MIN_BUNDLES_PER_HEAD: MIN_BUNDLES_PER_HEAD,
    MAX_BUNDLES_PER_HEAD: MAX_BUNDLES_PER_HEAD,
    MIN_LENGTH: MIN_LENGTH,
    MAX_LENGTH: MAX_LENGTH,
    LENGTHS: LENGTHS,
    TEXTURES: TEXTURES,
    LACE: LACE,
    FULLNESS: FULLNESS,
    calculate: calculate,
    chartBundles: chartBundles,
    distributeBundles: distributeBundles,
    buildQuoteUrl: buildQuoteUrl,
    uniqueSortedLengths: uniqueSortedLengths,
    parseGramsPerBundle: parseGramsPerBundle,
    convertWeftWeight: convertWeftWeight,
    piecesForTargetWeight: piecesForTargetWeight,
    gramsToKilograms: gramsToKilograms,
    gramsToOunces: gramsToOunces
  };
});
