#!/usr/bin/env node
/**
 * Static SEO checks for the 30 published content pages.
 * Fails on title/description length, invalid JSON-LD, bare Product markup,
 * broken local links, or red-line terms.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const CONTENT_PAGES = [
  "index.html",
  "catalog.html",
  "bundle-calculator/index.html",
  "virgin-hair-weft-wholesale.html",
  "hd-lace-closures-frontals-bulk.html",
  "salon-hair-extensions-supplier.html",
  "single-drawn-vs-double-drawn-hair.html",
  "hd-lace-vs-transparent-lace.html",
  "wholesale-sample-and-moq-guide.html",
  "quality-policy.html",
  "contact.html",
  "quote/index.html",
  "private-label-oem-human-hair.html",
  "human-hair-supplier-for-distributors.html",
  "613-bleachable-raw-remy-hair-guide.html",
  "bulk-human-hair-for-wig-makers.html",
  "hair-distributors-regional-wholesalers.html",
  "beauty-supply-store-wholesale-human-hair.html",
  "uk-europe-salon-hair-extensions-supplier.html",
  "613-blonde-raw-virgin-hair-wholesale.html",
  "raw-vs-virgin-remy-human-hair.html",
  "machine-weft-vs-hand-tied-weft.html",
  "genius-weft-wholesale.html",
  "privacy.html",
  "data-deletion.html",
  "hand-tied-vs-genius-weft-for-salons.html",
  "how-to-test-613-bleachable-wholesale-hair.html",
  "hair-extension-supplier-for-usa-salons.html",
  "private-label-hair-packaging-guide.html",
  "virgin-vs-raw-remy-hair-wholesale-guide.html",
];

const RED_LINE_TERMS = [
  "manufacturing partners",
  "weftdirect-quote.apps.grok.bot",
  "free sample",
  "7-day return",
  "money-back",
  // Personal real name is assembled so the published checker file itself
  // does not introduce a public hit for that name.
  ["Ja", "mes", " ", "Ku"].join(""),
  ["Ja", "mesKu"].join(""),
  ["渠", "文", "峰"].join(""),
];

const failures = [];

function fail(message) {
  failures.push(message);
}

function decodeEntities(value) {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function localTarget(fromFile, ref) {
  const cleaned = ref.split("#")[0].split("?")[0];
  if (!cleaned) return null;
  if (/^(https?:|mailto:|tel:|data:)/i.test(cleaned)) return null;
  const abs = cleaned.startsWith("/")
    ? path.join(ROOT, cleaned.slice(1))
    : path.resolve(path.dirname(path.join(ROOT, fromFile)), cleaned);
  return abs;
}

function existsLocal(target, ref) {
  if (!target) return true;
  if (fs.existsSync(target) && fs.statSync(target).isFile()) return true;
  if (ref.endsWith("/") || (fs.existsSync(target) && fs.statSync(target).isDirectory())) {
    return fs.existsSync(path.join(target, "index.html"));
  }
  if (!path.extname(target) && fs.existsSync(path.join(target, "index.html"))) return true;
  return false;
}

function collectRefs(html) {
  const refs = [];
  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) refs.push(match[1]);
  for (const attr of ["srcset", "imagesrcset"]) {
    const re = new RegExp(`\\b${attr}="([^"]+)"`, "g");
    for (const match of html.matchAll(re)) {
      for (const part of match[1].split(",")) {
        const url = part.trim().split(/\s+/)[0];
        if (url) refs.push(url);
      }
    }
  }
  return refs;
}

function typeList(node) {
  const value = node?.["@type"];
  if (!value) return [];
  return Array.isArray(value) ? value.map(String) : [String(value)];
}

function hasProductSnippetField(node) {
  return Boolean(node.offers || node.review || node.aggregateRating);
}

function walkJsonLd(node, file, trail) {
  if (Array.isArray(node)) {
    node.forEach((item, index) => walkJsonLd(item, file, `${trail}[${index}]`));
    return;
  }
  if (!node || typeof node !== "object") return;
  if (typeList(node).includes("Product") && !hasProductSnippetField(node)) {
    fail(
      `${file}: bare Product JSON-LD at ${trail} is missing offers, review, or aggregateRating`
    );
  }
  for (const [key, value] of Object.entries(node)) {
    walkJsonLd(value, file, `${trail}.${key}`);
  }
}

function checkJsonLdBlocks(file, html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (blocks.length === 0) fail(`${file}: no JSON-LD block`);
  blocks.forEach((block, index) => {
    try {
      const parsed = JSON.parse(block[1]);
      walkJsonLd(parsed, file, `JSON-LD[${index}]`);
    } catch (error) {
      fail(`${file}: JSON-LD block ${index} does not parse (${error.message})`);
    }
  });
}

function checkPage(file) {
  const html = fs.readFileSync(path.join(ROOT, file), "utf8");
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/);
  const descMatch = html.match(/<meta name="description" content="([^"]*)"/);
  if (!titleMatch) fail(`${file}: missing <title>`);
  else {
    const title = decodeEntities(titleMatch[1].trim());
    if (title.length > 60) fail(`${file}: title length ${title.length} > 60 (${title})`);
  }
  if (!descMatch) fail(`${file}: missing meta description`);
  else {
    const desc = decodeEntities(descMatch[1]);
    if (desc.length < 140 || desc.length > 155) {
      fail(`${file}: meta description length ${desc.length} is outside 140-155`);
    }
  }

  const canonicalMatch = html.match(/<link rel="canonical" href="([^"]+)"/);
  if (!canonicalMatch) fail(`${file}: missing canonical link`);

  checkJsonLdBlocks(file, html);

  for (const ref of collectRefs(html)) {
    if (ref.startsWith("#")) continue;
    const target = localTarget(file, ref);
    if (!target) continue;
    if (!existsLocal(target, ref.split("#")[0].split("?")[0])) {
      fail(`${file}: broken local path ${ref}`);
    }
  }

  const haystack = html.toLowerCase();
  for (const term of RED_LINE_TERMS) {
    if (haystack.includes(term.toLowerCase())) {
      fail(`${file}: red-line term hit: ${term}`);
    }
  }
}

function walkHtmlFiles(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtmlFiles(full, files);
    else if (entry.name.endsWith(".html") && !/^google/i.test(entry.name)) files.push(full);
  }
  return files;
}

function checkAllHtmlJsonLd() {
  for (const abs of walkHtmlFiles(ROOT)) {
    const rel = path.relative(ROOT, abs);
    if (CONTENT_PAGES.includes(rel)) continue;
    const html = fs.readFileSync(abs, "utf8");
    if (!html.includes("application/ld+json")) continue;
    checkJsonLdBlocks(rel, html);
  }
}

function checkSitemap() {
  const xml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  if (locs.length !== 30) fail(`sitemap.xml has ${locs.length} URLs, expected 30`);
  if (locs.some((loc) => loc.includes("google521b6c50400999b8"))) {
    fail("sitemap.xml must not include the Google verification file");
  }
  for (const file of CONTENT_PAGES) {
    const loc =
      file === "index.html"
        ? "https://weftdirect.com/"
        : file.endsWith("/index.html")
          ? `https://weftdirect.com/${file.replace(/index\.html$/, "")}`
          : `https://weftdirect.com/${file}`;
    if (!locs.includes(loc)) fail(`sitemap.xml missing ${loc}`);
  }
}

if (CONTENT_PAGES.length !== 30) {
  fail(`Checker is configured for ${CONTENT_PAGES.length} pages, expected 30`);
}

for (const file of CONTENT_PAGES) {
  if (!fs.existsSync(path.join(ROOT, file))) fail(`missing content page ${file}`);
  else checkPage(file);
}
checkAllHtmlJsonLd();
checkSitemap();

if (failures.length) {
  console.error(`SEO check failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}

console.log("SEO check passed for 30 content pages.");
console.log(" - title length <= 60");
console.log(" - meta description length 140-155");
console.log(" - JSON-LD parses");
console.log(" - no bare Product JSON-LD without offers, review, or aggregateRating");
console.log(" - local links and image/srcset paths resolve");
console.log(" - red-line terms: 0 hits");
