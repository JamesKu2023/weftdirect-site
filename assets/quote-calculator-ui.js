/* Quote page multi-SKU calculator UI. Depends on quote-calculator.js. */
(function () {
  "use strict";

  var calc = window.WeftDirectQuoteCalc;
  var root = document.getElementById("quote-calculator");
  if (!calc || !root) return;

  var rowsEl = document.getElementById("quote-sku-rows");
  var addBtn = document.getElementById("quote-add-sku");
  var applyBtn = document.getElementById("quote-apply-calc");
  var statusEl = document.getElementById("quote-calc-status");

  function rowTemplate(index) {
    return (
      '<div class="quote-sku-row" data-sku-row>' +
        '<div class="field-row">' +
          '<div class="field"><label>Product type</label>' +
            '<select name="productType">' +
              '<option value="bundles">Bundles</option>' +
              '<option value="wefts">Wefts</option>' +
              '<option value="lace">Lace / closure / frontal</option>' +
              '<option value="bulk">Loose bulk hair</option>' +
            "</select></div>" +
          '<div class="field"><label>Construction</label><input type="text" name="construction" placeholder="Machine weft, hand-tied, Genius"></div>' +
        "</div>" +
        '<div class="field-row">' +
          '<div class="field"><label>Grade</label><input type="text" name="grade" placeholder="Virgin Remy, raw, as specified"></div>' +
          '<div class="field"><label>Length</label><input type="text" name="length" placeholder="18 inch"></div>' +
        "</div>" +
        '<div class="field-row">' +
          '<div class="field"><label>Texture</label><input type="text" name="texture" placeholder="Body wave"></div>' +
          '<div class="field"><label>Color</label><input type="text" name="color" placeholder="Natural #1B"></div>' +
        "</div>" +
        '<div class="field-row">' +
          '<div class="field"><label>Pieces</label><input type="number" name="pieces" min="0" step="1" value="' + (index === 0 ? "20" : "10") + '" inputmode="numeric"></div>' +
          '<div class="field"><label>Grams per piece</label><input type="number" name="gramsPerPiece" min="0" step="1" value="' + (index === 0 ? "100" : "50") + '" inputmode="decimal"></div>' +
        "</div>" +
        '<div class="field"><label>Packaging option</label><input type="text" name="packaging" placeholder="Plain pack, hang tag, bag or box"></div>' +
        '<p class="small quote-line-total" data-line-total></p>' +
        '<button class="btn btn-outline" type="button" data-remove-sku>Remove this SKU</button>' +
      "</div>"
    );
  }

  function readRow(el) {
    function val(name) {
      var field = el.querySelector('[name="' + name + '"]');
      return field ? field.value : "";
    }
    return {
      productType: val("productType"),
      construction: val("construction"),
      grade: val("grade"),
      length: val("length"),
      texture: val("texture"),
      color: val("color"),
      pieces: val("pieces"),
      gramsPerPiece: val("gramsPerPiece"),
      packaging: val("packaging")
    };
  }

  function currentRows() {
    var nodes = rowsEl.querySelectorAll("[data-sku-row]");
    var rows = [];
    for (var i = 0; i < nodes.length; i++) rows.push(readRow(nodes[i]));
    return rows;
  }

  function render() {
    var result = calc.aggregate(currentRows());
    var nodes = rowsEl.querySelectorAll("[data-sku-row]");
    for (var i = 0; i < nodes.length; i++) {
      var line = result.lines[i];
      var out = nodes[i].querySelector("[data-line-total]");
      if (!out || !line) continue;
      out.textContent = line.lace
        ? line.pieces + " lace pieces (counted separately; weight is not converted)."
        : line.pieces + " pieces × " + line.gramsPerPiece + " g = " + line.grams + " g.";
    }
    var set = function (id, value) {
      var el = document.getElementById(id);
      if (el) el.textContent = value;
    };
    set("quote-total-hair-pieces", String(result.hairPieces));
    set("quote-total-lace-pieces", String(result.lacePieces));
    set("quote-total-grams", result.totalGrams + " g");
    set("quote-total-kg", result.kilograms.toFixed(3).replace(/\.?0+$/, "") + " kg");
    return result;
  }

  function addRow() {
    var wrap = document.createElement("div");
    wrap.innerHTML = rowTemplate(rowsEl.querySelectorAll("[data-sku-row]").length);
    rowsEl.appendChild(wrap.firstChild);
    render();
  }

  if (rowsEl && !rowsEl.querySelector("[data-sku-row]")) {
    addRow();
    addRow();
  }

  if (addBtn) addBtn.addEventListener("click", addRow);
  if (rowsEl) {
    rowsEl.addEventListener("input", render);
    rowsEl.addEventListener("change", render);
    rowsEl.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-remove-sku]");
      if (!btn) return;
      var row = btn.closest("[data-sku-row]");
      if (row && rowsEl.querySelectorAll("[data-sku-row]").length > 1) row.remove();
      render();
    });
  }

  if (applyBtn) {
    applyBtn.addEventListener("click", function () {
      var result = render();
      var summary = calc.formatSummary(result);
      var qty = document.getElementById("qty");
      var message = document.getElementById("message");
      if (qty) qty.value = result.hairPieces + " hair pieces, " + result.lacePieces + " lace pieces, " + result.totalGrams + " g";
      if (message) {
        message.value = (message.value ? message.value + "\n\n" : "") + summary;
      }
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = "Quote calculator totals were added to the request. Review them, then open email or copy the request.";
      }
    });
  }

  render();
})();
