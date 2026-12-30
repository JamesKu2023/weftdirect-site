/**
 * Related-guides cross-link module.
 * Existing pages keep their current related/guide sections in fragments/.
 * New guide pages can use defaultRelatedGuides() so they link back to the
 * matching product page and /quote/.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));

export const GUIDE_PRODUCT_LINKS = {
  "single-drawn-vs-double-drawn-hair.html": {
    productHref: "virgin-hair-weft-wholesale.html",
    productLabel: "Raw Virgin Hair Weft Wholesale",
    quoteHref: "/quote/?product=wefts",
  },
  "hd-lace-vs-transparent-lace.html": {
    productHref: "hd-lace-closures-frontals-bulk.html",
    productLabel: "HD Lace Closures &amp; Frontals Bulk",
    quoteHref: "/quote/?product=lace",
  },
  "wholesale-sample-and-moq-guide.html": {
    productHref: "catalog.html",
    productLabel: "Wholesale Catalog",
    quoteHref: "/quote/",
  },
  "raw-vs-virgin-remy-human-hair.html": {
    productHref: "virgin-hair-weft-wholesale.html",
    productLabel: "Raw Virgin Hair Weft Wholesale",
    quoteHref: "/quote/?product=wefts",
  },
  "machine-weft-vs-hand-tied-weft.html": {
    productHref: "virgin-hair-weft-wholesale.html",
    productLabel: "Raw Virgin Hair Weft Wholesale",
    quoteHref: "/quote/?product=wefts",
  },
  "613-bleachable-raw-remy-hair-guide.html": {
    productHref: "virgin-hair-weft-wholesale.html",
    productLabel: "Raw Virgin Hair Weft Wholesale",
    quoteHref: "/quote/?product=wefts",
  },
  "613-blonde-raw-virgin-hair-wholesale.html": {
    productHref: "virgin-hair-weft-wholesale.html",
    productLabel: "Raw Virgin Hair Weft Wholesale",
    quoteHref: "/quote/?product=wefts",
  },
  "genius-weft-wholesale.html": {
    productHref: "virgin-hair-weft-wholesale.html",
    productLabel: "Raw Virgin Hair Weft Wholesale",
    quoteHref: "/quote/?product=wefts",
  },
};

export function fragmentPath(pageFile, index) {
  const safe = pageFile.replaceAll("/", "__");
  return path.join(DIR, "related-guides", `${safe}.${index}.html`);
}

export function renderRelatedGuides(pageFile, index) {
  const file = fragmentPath(pageFile, index);
  if (!fs.existsSync(file)) {
    throw new Error(`Missing related-guides fragment ${file}`);
  }
  return fs.readFileSync(file, "utf8").replace(/\n$/, "");
}

export function defaultRelatedGuides(pageFile) {
  const map = GUIDE_PRODUCT_LINKS[pageFile];
  if (!map) {
    throw new Error(`No default related-guides mapping for ${pageFile}`);
  }
  return `    <section class="section" aria-labelledby="related-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Related Pages</p>
          <h2 id="related-heading">Continue Your Wholesale Research</h2>
        </div>
        <p>Read the matching product page <a href="${map.productHref}">${map.productLabel}</a>, then <a href="${map.quoteHref}">request a wholesale quote</a>.</p>
      </div>
    </section>`;
}
