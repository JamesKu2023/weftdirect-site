#!/usr/bin/env node
/**
 * One-time extractor: copies published HTML into src/ and writes shared chrome
 * partials. Safe to re-run; it overwrites src/ and partial page config from the
 * current committed HTML.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PARTIAL_NOINDEX } from "./partial-noindex.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const CONTENT_PAGES = [
  { file: "index.html", loc: "https://weftdirect.com/" },
  { file: "catalog.html", loc: "https://weftdirect.com/catalog.html" },
  { file: "bundle-calculator/index.html", loc: "https://weftdirect.com/bundle-calculator/" },
  { file: "virgin-hair-weft-wholesale.html", loc: "https://weftdirect.com/virgin-hair-weft-wholesale.html" },
  { file: "hd-lace-closures-frontals-bulk.html", loc: "https://weftdirect.com/hd-lace-closures-frontals-bulk.html" },
  { file: "salon-hair-extensions-supplier.html", loc: "https://weftdirect.com/salon-hair-extensions-supplier.html" },
  { file: "single-drawn-vs-double-drawn-hair.html", loc: "https://weftdirect.com/single-drawn-vs-double-drawn-hair.html" },
  { file: "hd-lace-vs-transparent-lace.html", loc: "https://weftdirect.com/hd-lace-vs-transparent-lace.html" },
  { file: "wholesale-sample-and-moq-guide.html", loc: "https://weftdirect.com/wholesale-sample-and-moq-guide.html" },
  { file: "quality-policy.html", loc: "https://weftdirect.com/quality-policy.html" },
  { file: "contact.html", loc: "https://weftdirect.com/contact.html" },
  { file: "quote/index.html", loc: "https://weftdirect.com/quote/" },
  { file: "private-label-oem-human-hair.html", loc: "https://weftdirect.com/private-label-oem-human-hair.html" },
  { file: "human-hair-supplier-for-distributors.html", loc: "https://weftdirect.com/human-hair-supplier-for-distributors.html" },
  { file: "613-bleachable-raw-remy-hair-guide.html", loc: "https://weftdirect.com/613-bleachable-raw-remy-hair-guide.html" },
  { file: "bulk-human-hair-for-wig-makers.html", loc: "https://weftdirect.com/bulk-human-hair-for-wig-makers.html" },
  { file: "hair-distributors-regional-wholesalers.html", loc: "https://weftdirect.com/hair-distributors-regional-wholesalers.html" },
  { file: "beauty-supply-store-wholesale-human-hair.html", loc: "https://weftdirect.com/beauty-supply-store-wholesale-human-hair.html" },
  { file: "uk-europe-salon-hair-extensions-supplier.html", loc: "https://weftdirect.com/uk-europe-salon-hair-extensions-supplier.html" },
  { file: "613-blonde-raw-virgin-hair-wholesale.html", loc: "https://weftdirect.com/613-blonde-raw-virgin-hair-wholesale.html" },
  { file: "raw-vs-virgin-remy-human-hair.html", loc: "https://weftdirect.com/raw-vs-virgin-remy-human-hair.html" },
  { file: "machine-weft-vs-hand-tied-weft.html", loc: "https://weftdirect.com/machine-weft-vs-hand-tied-weft.html" },
  { file: "genius-weft-wholesale.html", loc: "https://weftdirect.com/genius-weft-wholesale.html" },
];

const RELATED_OPEN_RE =
  /<section\b[^>]*(?:id="b2b-buying-guides"|id="related-sourcing"|aria-labelledby="related-heading")[^>]*>/g;

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function extractSection(html, openIndex) {
  const openEnd = html.indexOf(">", openIndex);
  if (openEnd === -1) throw new Error("Unclosed section tag");
  let depth = 1;
  let i = openEnd + 1;
  while (i < html.length && depth > 0) {
    const nextOpen = html.indexOf("<section", i);
    const nextClose = html.indexOf("</section>", i);
    if (nextClose === -1) throw new Error("Missing </section>");
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1;
      i = nextOpen + 8;
    } else {
      depth -= 1;
      i = nextClose + 10;
    }
  }
  return { start: openIndex, end: i, html: html.slice(openIndex, i) };
}

function findRelatedSections(html) {
  const sections = [];
  RELATED_OPEN_RE.lastIndex = 0;
  let match;
  while ((match = RELATED_OPEN_RE.exec(html))) {
    sections.push(extractSection(html, match.index));
    RELATED_OPEN_RE.lastIndex = sections[sections.length - 1].end;
  }
  return sections;
}

function headerMeta(headerHtml, file) {
  const nested = file.includes("/");
  const currentMatch = headerHtml.match(/<a\b[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/);
  const quoteMatch = headerHtml.match(/<a class="btn btn-primary" href="([^"]+)"/);
  let current = null;
  if (currentMatch) {
    const label = currentMatch[1];
    if (label === "Home") current = "home";
    else if (label === "Wholesale Catalog") current = "catalog";
    else if (label === "Bundle Calculator") current = "calculator";
    else if (label === "Quality &amp; Export") current = "quality";
    else if (label === "Contact") current = "contact";
    else if (label === "Get Wholesale Quote") current = "quote";
  }
  return {
    nested,
    current,
    quoteHref: quoteMatch ? quoteMatch[1] : "/quote/",
    assetPrefix: nested ? "/" : "",
    pathPrefix: nested ? "/" : "",
  };
}

function footerMeta(footerHtml, file) {
  const nested = file.includes("/");
  const brandMatch = footerHtml.match(
    /<\/h2>([\s\S]*?)\n        <\/div>\s*<div>\s*<p class="eyebrow">Pages<\/p>/
  );
  const guidesMatch = footerHtml.match(
    /<p class="eyebrow">Buyer Guides<\/p>\s*<ul>([\s\S]*?)<\/ul>/
  );
  const contactQuote = footerHtml.match(
    /<p class="eyebrow">Contact<\/p>[\s\S]*?<a href="([^"]+)">Get Wholesale Quote<\/a>/
  );
  const indentMatch = footerHtml.match(/^(\s*)<footer class="site-footer">/);
  if (!brandMatch || !guidesMatch || !contactQuote) {
    throw new Error(`Could not parse footer for ${file}`);
  }
  const guides = [...guidesMatch[1].matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><\/li>/g)].map(
    (m) => ({ href: m[1], label: m[2] })
  );
  return {
    nested,
    assetPrefix: nested ? "/" : "",
    pathPrefix: nested ? "/" : "",
    brandHtml: brandMatch[1],
    guides,
    contactQuoteHref: contactQuote[1],
    copyright: footerHtml.includes("&amp;copy;") ? "&amp;copy;" : "&copy;",
    indent: indentMatch ? indentMatch[1] : "  ",
  };
}

function writeHeaderPartial() {
  const html = `  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/" aria-label="WeftDirect home"><img src="{{assetPrefix}}assets/logo-weftdirect.svg" width="270" height="64" alt="WeftDirect — Wholesale Human Hair" decoding="async"></a>
      <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button>
      <nav class="nav" id="site-nav" aria-label="Main">
        <a href="/"{{homeCurrent}}>Home</a>
        <a href="{{pathPrefix}}catalog.html"{{catalogCurrent}}>Wholesale Catalog</a>
        <a href="/bundle-calculator/"{{calculatorCurrent}}>Bundle Calculator</a>
        <a href="{{pathPrefix}}quality-policy.html"{{qualityCurrent}}>Quality &amp; Export</a>
        <a href="{{pathPrefix}}contact.html"{{contactCurrent}}>Contact</a>
        <a class="btn btn-primary" href="{{quoteHref}}"{{quoteCurrent}}>Get Wholesale Quote</a>
      </nav>
    </div>
  </header>
`;
  fs.writeFileSync(path.join(ROOT, "partials/header.html"), PARTIAL_NOINDEX + html);
}

function writeFooterPartial() {
  const html = `{{indent}}<footer class="site-footer">
    <div class="container">
      <div class="footer-grid footer-grid-4">
        <div>
          <h2 class="footer-brand"><img src="{{assetPrefix}}assets/logo-weftdirect-light.svg" width="270" height="64" alt="WeftDirect" loading="lazy" decoding="async"></h2>{{brandHtml}}
        </div>
        <div>
          <p class="eyebrow">Pages</p>
          <ul>
            <li><a href="/">Home</a></li>
            <li><a href="{{pathPrefix}}catalog.html">Products</a></li>
            <li><a href="/bundle-calculator/">Hair Bundle Calculator</a></li>
            <li><a href="{{pathPrefix}}quality-policy.html">Quality &amp; Service</a></li>
            <li><a href="{{pathPrefix}}contact.html">Sample &amp; Wholesale Request</a></li>
            <li><a href="/quote/">Wholesale Quote</a></li>
          </ul>
        </div>
        <div>
          <p class="eyebrow">Buyer Guides</p>
          <ul>
{{guidesHtml}}
          </ul>
        </div>
        <div>
          <p class="eyebrow">Contact</p>
          <ul>
            <li>Mack</li>
            <li><a href="{{contactQuoteHref}}">Get Wholesale Quote</a></li>
            <li>Email: <a href="mailto:sales@weftdirect.com">sales@weftdirect.com</a></li>
            <li><a href="https://www.pinterest.com/weftdirect/" target="_blank" rel="noopener noreferrer">WeftDirect on Pinterest</a></li>
            <li><a href="https://www.instagram.com/weftdirect/" target="_blank" rel="noopener noreferrer">Instagram</a></li>
            <li><a href="https://www.facebook.com/remyhairweaving" target="_blank" rel="noopener noreferrer">Facebook</a></li>
            <li><a href="https://www.youtube.com/@WeftDirect" target="_blank" rel="noopener noreferrer">WeftDirect on YouTube</a></li>
          </ul>
          <p class="small">Specifications are confirmed in writing before production.</p>
        </div>
      </div>
      <div class="footer-bottom">
        <span>{{copyright}} 2026 WeftDirect</span>
        <span>Inquiry details are used only to reply to your request.</span>
      </div>
    </div>
  </footer>
`;
  fs.writeFileSync(path.join(ROOT, "partials/footer.html"), PARTIAL_NOINDEX + html);
}

function writeRelatedGuidesModule() {
  const moduleSource = `/**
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
  return path.join(DIR, "related-guides", \`\${safe}.\${index}.html\`);
}

export function renderRelatedGuides(pageFile, index) {
  const file = fragmentPath(pageFile, index);
  if (!fs.existsSync(file)) {
    throw new Error(\`Missing related-guides fragment \${file}\`);
  }
  return fs.readFileSync(file, "utf8").replace(/\\n$/, "");
}

export function defaultRelatedGuides(pageFile) {
  const map = GUIDE_PRODUCT_LINKS[pageFile];
  if (!map) {
    throw new Error(\`No default related-guides mapping for \${pageFile}\`);
  }
  return \`    <section class="section" aria-labelledby="related-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Related Pages</p>
          <h2 id="related-heading">Continue Your Wholesale Research</h2>
        </div>
        <p>Read the matching product page <a href="\${map.productHref}">\${map.productLabel}</a>, then <a href="\${map.quoteHref}">request a wholesale quote</a>.</p>
      </div>
    </section>\`;
}
`;
  fs.writeFileSync(path.join(ROOT, "partials/related-guides.mjs"), moduleSource);

  const template = `    <section class="section" aria-labelledby="related-heading">
      <div class="container">
        <div class="section-head">
          <p class="eyebrow">Related Pages</p>
          <h2 id="related-heading">Continue Your Wholesale Research</h2>
        </div>
        <p>Read the matching product page <a href="{{productHref}}">{{productLabel}}</a>, then <a href="{{quoteHref}}">request a wholesale quote</a>.</p>
      </div>
    </section>
`;
  fs.writeFileSync(path.join(ROOT, "partials/related-guides.html"), PARTIAL_NOINDEX + template);
}

function extractPage(page) {
  const published = fs.readFileSync(path.join(ROOT, page.file), "utf8");
  const headerMatch = published.match(/[ \t]*<header class="site-header">[\s\S]*?<\/header>/);
  const footerMatch = published.match(/[ \t]*<footer class="site-footer">[\s\S]*?<\/footer>/);
  if (!headerMatch || !footerMatch) {
    throw new Error(`Missing header or footer in ${page.file}`);
  }

  const related = findRelatedSections(published);
  let src = published;
  // Replace from the end so earlier indexes stay valid.
  const replacements = [
    { start: footerMatch.index, end: footerMatch.index + footerMatch[0].length, text: "<!-- include:footer -->" },
    { start: headerMatch.index, end: headerMatch.index + headerMatch[0].length, text: "<!-- include:header -->" },
    ...related.map((section, index) => ({
      start: section.start,
      end: section.end,
      text: `<!-- include:related-guides:${index} -->`,
    })),
  ].sort((a, b) => b.start - a.start);

  for (const replacement of replacements) {
    src = src.slice(0, replacement.start) + replacement.text + src.slice(replacement.end);
  }

  const srcPath = path.join(ROOT, "src", page.file);
  ensureDir(srcPath);
  fs.writeFileSync(srcPath, src);

  const relatedDir = path.join(ROOT, "partials/related-guides");
  fs.mkdirSync(relatedDir, { recursive: true });
  related.forEach((section, index) => {
    const safe = page.file.replaceAll("/", "__");
    fs.writeFileSync(path.join(relatedDir, `${safe}.${index}.html`), `${PARTIAL_NOINDEX}${section.html}\n`);
  });

  return {
    file: page.file,
    loc: page.loc,
    header: headerMeta(headerMatch[0], page.file),
    footer: footerMeta(footerMatch[0], page.file),
    relatedCount: related.length,
  };
}

function main() {
  fs.mkdirSync(path.join(ROOT, "partials"), { recursive: true });
  fs.mkdirSync(path.join(ROOT, "src"), { recursive: true });
  writeHeaderPartial();
  writeFooterPartial();
  writeRelatedGuidesModule();

  const pages = CONTENT_PAGES.map(extractPage);
  fs.writeFileSync(
    path.join(ROOT, "partials/pages.json"),
    `${JSON.stringify({ pages }, null, 2)}\n`
  );
  console.log(`Extracted ${pages.length} pages into src/ and partials/.`);
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) main();
