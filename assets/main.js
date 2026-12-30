/* WeftDirect — lightweight site script. No dependencies. */
(function () {
  "use strict";

  /* Mobile navigation */
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.tagName === "A") {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  /* One-click copy: sales email + wholesale inquiry template (contact page) */
  var copyEmailBtn = document.getElementById("btn-copy-email");
  var copyTplBtn = document.getElementById("btn-copy-template");
  var copyStatus = document.getElementById("copy-status");
  var tplArea = document.getElementById("inquiry-template");
  var SALES_EMAIL = "sales@weftdirect.com";

  function copyNotice(msg, isError) {
    if (!copyStatus) return;
    copyStatus.hidden = false;
    copyStatus.textContent = msg;
    copyStatus.classList.toggle("error", !!isError);
  }

  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, okMsg, failMsg, selectEl) {
    var fail = function () {
      if (legacyCopy(text)) { copyNotice(okMsg, false); return; }
      if (selectEl) { try { selectEl.focus(); selectEl.select(); } catch (e) { /* ignore */ } }
      copyNotice(failMsg, true);
    };
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext !== false) {
      navigator.clipboard.writeText(text).then(function () { copyNotice(okMsg, false); }, fail);
    } else {
      fail();
    }
  }

  if (copyEmailBtn) {
    copyEmailBtn.addEventListener("click", function () {
      copyText(SALES_EMAIL, "Copied " + SALES_EMAIL + ". Paste it into your email app or webmail.",
        "Copy was not available. Our address is " + SALES_EMAIL + ".", tplArea);
    });
  }
  if (copyTplBtn && tplArea) {
    copyTplBtn.addEventListener("click", function () {
      copyText(tplArea.value, "Inquiry template copied. Fill it in and email it to " + SALES_EMAIL + ".",
        "Copy was not available. The template is selected below; copy it manually and email it to " + SALES_EMAIL + ".", tplArea);
    });
  }

  var form = document.getElementById("rfq-form");
  if (!form) return;

  var RECIPIENT = "sales@weftdirect.com";
  var status = document.getElementById("form-status");
  var previewWrap = document.getElementById("preview-wrap");
  var preview = document.getElementById("inquiry-preview");

  /* Prefill from ?product= and bundle-calculator query parameters */
  var map = { wefts: "Wefts & Bundles", lace: "Lace Closures & Frontals", oem: "Custom OEM", private: "Private Label", other: "Other" };
  var laceMap = {
    none: "Leave-out / no lace piece",
    "4x4": "4x4 closure",
    "5x5": "5x5 closure",
    "13x4": "13x4 frontal",
    "13x6": "13x6 frontal"
  };
  var fullnessMap = { natural: "Natural", full: "Full (Standard)", extra: "Extra Full" };

  function setField(name, value) {
    var el = form.elements[name];
    if (el && typeof el.value === "string" && value) el.value = value;
  }

  function checkProduct(label) {
    var boxes = form.querySelectorAll('input[name="product"]');
    for (var i = 0; i < boxes.length; i++) {
      if (boxes[i].value === label) boxes[i].checked = true;
    }
  }

  function checkOrderType(value) {
    var radios = form.querySelectorAll('input[name="order_type"]');
    for (var i = 0; i < radios.length; i++) {
      if (radios[i].value === value) radios[i].checked = true;
    }
  }

  try {
    var params = new URLSearchParams(window.location.search);
    var p = params.get("product");
    if (p && map[p.toLowerCase()]) checkProduct(map[p.toLowerCase()]);
    if (params.get("line") === "weft-bundles") checkProduct("Wefts & Bundles");
    if (params.get("lace") && params.get("lace") !== "none") checkProduct("Lace Closures & Frontals");

    var texture = params.get("texture") || "";
    var lengths = params.get("lengths") || "";
    var lengthBits = [];
    if (lengths) lengthBits.push(lengths);
    if (texture) lengthBits.push(texture);
    if (lengthBits.length) setField("lengths", lengthBits.join(", "));

    var qty = params.get("qty") || "";
    var bundles = params.get("bundles") || "";
    var heads = params.get("heads") || "";
    if (!qty && bundles) {
      qty = bundles + (bundles === "1" ? " bundle" : " bundles");
      if (heads && heads !== "1") qty += " / " + heads + " heads";
    }
    if (qty) setField("qty", qty);

    var summary = params.get("summary") || params.get("message") || "";
    if (!summary) {
      var detail = [];
      if (params.get("line")) detail.push("Line: " + params.get("line"));
      if (texture) detail.push("Texture: " + texture);
      if (lengths) detail.push("Lengths: " + lengths);
      if (params.get("lace")) detail.push("Lace piece: " + (laceMap[params.get("lace")] || params.get("lace")));
      if (params.get("fullness")) detail.push("Fullness: " + (fullnessMap[params.get("fullness")] || params.get("fullness")));
      if (params.get("bundlesPerHead")) detail.push("Bundles per head: " + params.get("bundlesPerHead"));
      if (bundles) detail.push("Total bundles: " + bundles);
      if (heads) detail.push("Heads / sets: " + heads);
      if (params.get("grams")) detail.push("Planning weight: " + params.get("grams") + " g");
      if (detail.length) {
        summary = "Calculator / catalog specs:\n" + detail.join("\n") + "\nExact wholesale specs and quotes are confirmed in writing per order.";
      }
    }
    if (summary) setField("message", summary);

    var orderType = (params.get("order_type") || params.get("orderType") || "").toLowerCase();
    if (orderType === "sample") checkOrderType("Sample");
    else if (orderType === "both") checkOrderType("Both");
    else if (orderType === "bulk" || (heads && heads !== "1") || params.get("buyerType") === "wholesale") checkOrderType("Bulk");

    var prefillNote = document.getElementById("prefill-note");
    if (prefillNote && (p || lengths || texture || bundles || summary || qty)) prefillNote.hidden = false;
  } catch (e) { /* ignore */ }

  function val(name) {
    var el = form.elements[name];
    return el && typeof el.value === "string" ? el.value.trim() : "";
  }

  function checkedValues(name) {
    var out = [];
    var list = form.querySelectorAll('input[name="' + name + '"]:checked');
    for (var i = 0; i < list.length; i++) out.push(list[i].value);
    return out;
  }

  function showStatus(msg, isError) {
    if (!status) return;
    status.hidden = false;
    status.textContent = msg;
    status.classList.toggle("error", !!isError);
  }

  function validate() {
    var missing = [];
    if (!val("name")) missing.push("Name");
    if (!val("country")) missing.push("Country");
    var email = val("email");
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) missing.push("a valid Email");
    if (checkedValues("product").length === 0) missing.push("Product Interest");
    if (checkedValues("order_type").length === 0) missing.push("Sample or Bulk");
    if (missing.length) {
      showStatus("Please complete: " + missing.join(", ") + ".", true);
      return false;
    }
    return true;
  }

  function isBot() {
    var hp = form.elements["company_website"];
    return hp && hp.value;
  }

  function buildInquiry() {
    var lines = [
      "Sample / Wholesale Request — WeftDirect",
      "",
      "Name: " + val("name"),
      "Salon or Company: " + (val("company") || "-"),
      "Country: " + val("country"),
      "Email: " + val("email"),
      "WhatsApp: " + (val("whatsapp") || "-"),
      "Product Interest: " + checkedValues("product").join(", "),
      "Lengths & Textures: " + (val("lengths") || "-"),
      "Estimated Qty: " + (val("qty") || "-"),
      "Sample or Bulk: " + checkedValues("order_type").join(", "),
      "",
      "Message:",
      val("message") || "-"
    ];
    return lines.join("\n");
  }

  function subject() {
    var who = val("company") || val("name") || "Buyer";
    return "Sample / Wholesale Request — " + who + " (" + (val("country") || "") + ")";
  }

  function showPreview(text) {
    if (preview && previewWrap) {
      preview.value = text;
      previewWrap.hidden = false;
    }
  }

  var mailBtn = document.getElementById("btn-mailto");
  var copyBtn = document.getElementById("btn-copy");

  if (mailBtn) {
    mailBtn.addEventListener("click", function () {
      if (isBot()) return;
      if (!validate()) return;
      var body = buildInquiry();
      showPreview(body);
      var href = "mailto:" + RECIPIENT + "?subject=" + encodeURIComponent(subject()) + "&body=" + encodeURIComponent(body);
      showStatus("Opening your email app with the request filled in. If nothing opens, copy the request below and email it to " + RECIPIENT + ".", false);
      window.location.href = href;
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      if (isBot()) return;
      if (!validate()) return;
      var body = buildInquiry();
      showPreview(body);
      var done = function () {
        showStatus("Request copied. Paste it into an email to " + RECIPIENT + ".", false);
      };
      var fallback = function () {
        try {
          preview.focus();
          preview.select();
          var ok = document.execCommand("copy");
          if (ok) { done(); return; }
        } catch (e) { /* ignore */ }
        showStatus("Copy was not available. Please select the request text below and copy it manually, then email it to " + RECIPIENT + ".", true);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(body).then(done, fallback);
      } else {
        fallback();
      }
    });
  }

  /* If a form endpoint is configured later (see HTML comments), allow native submit.
     Until then, prevent submit and guide the visitor to the email / copy buttons. */
  form.addEventListener("submit", function (e) {
    var action = form.getAttribute("action") || "";
    if (!action || action === "#") {
      e.preventDefault();
      if (isBot()) return;
      if (!validate()) return;
      showPreview(buildInquiry());
      showStatus("Please use \"Open Email with This Request\" or \"Copy Request\" to send it to " + RECIPIENT + ".", false);
    } else if (isBot()) {
      e.preventDefault();
    } else if (!validate()) {
      e.preventDefault();
    }
  });
})();
