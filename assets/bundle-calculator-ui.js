/* WeftDirect bundle calculator page UI. Depends on bundle-calculator.js. */
(function () {
  "use strict";

  var calc = window.WeftDirectBundleCalc;
  var form = document.getElementById("bundle-calculator-form");
  if (!calc || !form) return;

  var errorEl = document.getElementById("calc-error");
  var resultsEl = document.getElementById("calc-results");
  var quoteBtn = document.getElementById("calc-quote-btn");
  var copyBtn = document.getElementById("calc-copy-btn");
  var copyStatus = document.getElementById("calc-copy-status");
  var wholesaleWrap = document.getElementById("wholesale-qty-wrap");
  var headsInput = document.getElementById("heads");
  var lastResult = null;

  function selectedLengths() {
    var boxes = form.querySelectorAll('input[name="length"]:checked');
    var out = [];
    for (var i = 0; i < boxes.length; i++) out.push(Number(boxes[i].value));
    return out;
  }

  function selectedValue(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }

  function currentInput() {
    return {
      texture: selectedValue("texture"),
      lengths: selectedLengths(),
      lace: selectedValue("lace"),
      fullness: selectedValue("fullness"),
      buyerType: selectedValue("buyerType"),
      heads: headsInput ? headsInput.value : 1,
      gramsPerBundle: (document.getElementById("grams-per-bundle") || {}).value
    };
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function toggleWholesale() {
    var wholesale = selectedValue("buyerType") === "wholesale";
    if (wholesaleWrap) wholesaleWrap.hidden = !wholesale;
  }

  function render() {
    toggleWholesale();
    var result = calc.calculate(currentInput());
    lastResult = result;
    if (!result.ok) {
      if (errorEl) {
        errorEl.hidden = false;
        errorEl.textContent = result.errors.join(" ");
      }
      if (resultsEl) resultsEl.hidden = true;
      setText("out-summary", result.errors.join(" "));
      if (quoteBtn) {
        quoteBtn.setAttribute("aria-disabled", "true");
        quoteBtn.href = "/quote/?product=wefts";
      }
      return;
    }

    if (errorEl) errorEl.hidden = true;
    if (resultsEl) resultsEl.hidden = false;
    if (quoteBtn) {
      quoteBtn.removeAttribute("aria-disabled");
      quoteBtn.href = result.quoteUrl;
    }

    setText("out-bundles-head", String(result.bundlesPerHead));
    setText("out-bundles-total", String(result.totalBundles));
    setText("out-grams-head", result.gramsPerHead + " g");
    setText("out-grams-total", result.totalGrams + " g");
    setText("out-kg-total", (result.totalGrams / 1000).toFixed(3).replace(/\.?0+$/, "") + " kg");
    var note = document.getElementById("calc-weight-note");
    if (note) {
      note.textContent = "Planning weight uses " + result.gramsPerBundle + " g per bundle. Packed weight, hair grade, color and availability are confirmed in writing for each order. This page does not quote a price.";
    }
    setText("out-heads", String(result.heads));
    setText("out-breakdown", result.breakdownText);
    setText("out-summary", result.texture.label + " · " + result.lengthLabel + " · " + result.lace.label + " · " + result.fullness.label);

    var wholesaleBits = document.querySelectorAll("[data-wholesale-only]");
    for (var i = 0; i < wholesaleBits.length; i++) {
      wholesaleBits[i].hidden = result.buyerType !== "wholesale";
    }
  }

  function copySpecs() {
    if (!lastResult || !lastResult.ok) return;
    var text = lastResult.specsText;
    var done = function () {
      if (!copyStatus) return;
      copyStatus.hidden = false;
      copyStatus.textContent = "Calculator specs copied. Paste them into the quote request or an email to sales@weftdirect.com.";
      copyStatus.classList.remove("error");
    };
    var fail = function () {
      if (!copyStatus) return;
      copyStatus.hidden = false;
      copyStatus.textContent = "Copy was not available. Select the specs in the results and copy them manually.";
      copyStatus.classList.add("error");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else {
      fail();
    }
  }

  form.addEventListener("change", render);
  form.addEventListener("input", render);
  if (copyBtn) copyBtn.addEventListener("click", copySpecs);
  if (quoteBtn) {
    quoteBtn.addEventListener("click", function (e) {
      if (!lastResult || !lastResult.ok) e.preventDefault();
    });
  }

  var presetButtons = document.querySelectorAll("[data-heads]");
  for (var p = 0; p < presetButtons.length; p++) {
    presetButtons[p].addEventListener("click", function (e) {
      var btn = e.currentTarget;
      var wholesale = form.querySelector('input[name="buyerType"][value="wholesale"]');
      if (wholesale) wholesale.checked = true;
      if (headsInput) headsInput.value = btn.getAttribute("data-heads");
      render();
    });
  }

  var weightQty = document.getElementById("weft-weight-qty");
  var weightEach = document.getElementById("weft-weight-each");
  var weightTarget = document.getElementById("weft-weight-target");
  function renderWeftWeight() {
    if (!weightQty || !weightEach) return;
    var converted = calc.convertWeftWeight(weightQty.value, weightEach.value);
    var reverse = weightTarget ? calc.piecesForTargetWeight(weightTarget.value, weightEach.value) : null;
    var set = function (id, value) {
      var el = document.getElementById(id);
      if (el) el.textContent = value;
    };
    if (converted.ok) {
      set("weft-weight-grams", converted.totalGrams + " g");
      set("weft-weight-kg", converted.kilograms.toFixed(3).replace(/\.?0+$/, "") + " kg");
      set("weft-weight-oz", converted.ounces.toFixed(2) + " oz");
    }
    if (reverse && reverse.ok) set("weft-weight-pieces", String(reverse.pieces));
  }
  if (weightQty) weightQty.addEventListener("input", renderWeftWeight);
  if (weightEach) weightEach.addEventListener("input", renderWeftWeight);
  if (weightTarget) weightTarget.addEventListener("input", renderWeftWeight);
  renderWeftWeight();

  render();
})();
