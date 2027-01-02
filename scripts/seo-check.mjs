#!/usr/bin/env node
/**
 * Static SEO checks for the 29 published content pages plus the merge redirect stub.
 * Fails on title/description length, invalid JSON-LD, bare Product markup,
 * FAQ markup that differs from the visible FAQ, broken local links, red-line
 * terms, wrong robots directives, sitemap count, or missing contextual links.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PARTIAL_NOINDEX } from "./partial-noindex.mjs";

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
];

const REDIRECT_STUB = "virgin-vs-raw-remy-hair-wholesale-guide.html";
const REDIRECT_TARGET = "https://weftdirect.com/raw-vs-virgin-remy-human-hair.html";

const INDEXED_PAGES = [
  "index.html",
  "catalog.html",
  "bundle-calculator/index.html",
  "virgin-hair-weft-wholesale.html",
  "hd-lace-closures-frontals-bulk.html",
  "salon-hair-extensions-supplier.html",
  "quote/index.html",
  "private-label-oem-human-hair.html",
  "human-hair-supplier-for-distributors.html",
  "beauty-supply-store-wholesale-human-hair.html",
  "uk-europe-salon-hair-extensions-supplier.html",
  "613-blonde-raw-virgin-hair-wholesale.html",
  "genius-weft-wholesale.html",
];

const UNINDEXED_COMMERCIAL = [
  "single-drawn-vs-double-drawn-hair.html",
  "hd-lace-vs-transparent-lace.html",
  "wholesale-sample-and-moq-guide.html",
  "quality-policy.html",
  "contact.html",
  "613-bleachable-raw-remy-hair-guide.html",
  "bulk-human-hair-for-wig-makers.html",
  "hair-distributors-regional-wholesalers.html",
  "raw-vs-virgin-remy-human-hair.html",
  "machine-weft-vs-hand-tied-weft.html",
  "hand-tied-vs-genius-weft-for-salons.html",
  "how-to-test-613-bleachable-wholesale-hair.html",
  "hair-extension-supplier-for-usa-salons.html",
  "private-label-hair-packaging-guide.html",
];

const KEYWORD_PAGE_MAP = [
  ["hair bundle calculator", "bundle-calculator/index.html"],
  ["wholesale hair quote calculator", "quote/index.html"],
  ["private label human hair wholesale", "private-label-oem-human-hair.html"],
  ["genius weft wholesale", "genius-weft-wholesale.html"],
  ["613 blonde human hair wholesale", "613-blonde-raw-virgin-hair-wholesale.html"],
  ["raw vs virgin remy hair", "raw-vs-virgin-remy-human-hair.html"],
  ["human hair weft wholesale", "virgin-hair-weft-wholesale.html"],
];

const RED_LINE_TERMS = [
  "manufacturing partners",
  "weftdirect-quote.apps.grok.bot",
  "apps.grok.bot",
  "free sample",
  "warranty",
  "7-day return",
  "money-back",
  "guaranteed 613",
  ["Ja", "mes", " ", "Ku"].join(""),
  ["Ja", "mesKu"].join(""),
  ["渠", "文", "峰"].join(""),
];

const failures = [];
const reminders = [];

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

function walkJsonLd(node, file, trail) {
  if (Array.isArray(node)) {
    node.forEach((item, index) => walkJsonLd(item, file, `${trail}[${index}]`));
    return;
  }
  if (!node || typeof node !== "object") return;
  if (typeList(node).includes("Product") || typeList(node).includes("ProductGroup")) {
    fail(`${file}: Product JSON-LD is not allowed at ${trail}`);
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

function visibleText(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function collectFaqMarkup(node, entries = []) {
  if (Array.isArray(node)) node.forEach((item) => collectFaqMarkup(item, entries));
  else if (node && typeof node === "object") {
    if (typeList(node).includes("FAQPage")) {
      for (const item of node.mainEntity || []) entries.push([item.name, item.acceptedAnswer?.text]);
    }
    Object.values(node).forEach((value) => collectFaqMarkup(value, entries));
  }
  return entries;
}

function checkFaqMatchesVisible(file, html) {
  const visible = [
    ...html.matchAll(/<details class="faq-item"[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g),
  ].map((match) => [visibleText(match[1]), visibleText(match[2])]);
  const markup = [];
  for (const block of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      collectFaqMarkup(JSON.parse(block[1]), markup);
    } catch {
      return;
    }
  }
  if (visible.length !== markup.length) {
    fail(`${file}: ${markup.length} FAQ JSON-LD entries but ${visible.length} visible FAQ entries`);
    return;
  }
  markup.forEach(([question, answer], index) => {
    if (question !== visible[index][0] || answer !== visible[index][1]) {
      fail(`${file}: FAQ JSON-LD does not match the visible FAQ for "${visible[index][0]}"`);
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
  checkFaqMatchesVisible(file, html);

  const robots = [...html.matchAll(/<meta name="robots" content="([^"]*)"/g)].map((match) => match[1]);
  if (robots.length !== 1 || !robots[0].startsWith("index, follow")) {
    fail(`${file}: expected exactly one "index, follow" robots meta, found ${JSON.stringify(robots)}`);
  }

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

  if (html.includes("virgin-vs-raw-remy-hair-wholesale-guide.html") && file !== REDIRECT_STUB) {
    fail(`${file}: still links to the merged virgin-vs-raw guide`);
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
    if (CONTENT_PAGES.includes(rel) || rel === REDIRECT_STUB || rel.startsWith("src/") || rel.startsWith("partials/")) continue;
    const html = fs.readFileSync(abs, "utf8");
    if (!html.includes("application/ld+json")) continue;
    checkJsonLdBlocks(rel, html);
  }
}

function checkPartialsNoindex() {
  for (const abs of walkHtmlFiles(path.join(ROOT, "partials"))) {
    if (!fs.readFileSync(abs, "utf8").startsWith(PARTIAL_NOINDEX)) {
      fail(`${path.relative(ROOT, abs)}: must start with the robots noindex line`);
    }
  }
  const robotsTxt = fs.readFileSync(path.join(ROOT, "robots.txt"), "utf8");
  if (/^\s*disallow:\s*\/partials/im.test(robotsTxt)) {
    fail("robots.txt must not block /partials/, or crawlers cannot read its noindex");
  }
}

function checkSitemap() {
  const xml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  if (locs.length !== 29) fail(`sitemap.xml has ${locs.length} URLs, expected 29`);
  if (locs.some((loc) => loc.includes("virgin-vs-raw-remy-hair-wholesale-guide.html"))) {
    fail("sitemap.xml must not include the merged redirect URL");
  }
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

function checkRedirectStub() {
  const file = path.join(ROOT, REDIRECT_STUB);
  if (!fs.existsSync(file)) {
    fail(`missing redirect stub ${REDIRECT_STUB}`);
    return;
  }
  const html = fs.readFileSync(file, "utf8");
  if (!html.includes('http-equiv="refresh"') || !html.includes(REDIRECT_TARGET)) {
    fail(`${REDIRECT_STUB}: missing instant meta refresh to ${REDIRECT_TARGET}`);
  }
  if (!html.includes(`rel="canonical" href="${REDIRECT_TARGET}"`)) {
    fail(`${REDIRECT_STUB}: canonical must point to ${REDIRECT_TARGET}`);
  }
  if (!/name="robots" content="noindex, follow"/.test(html)) {
    fail(`${REDIRECT_STUB}: expected noindex, follow`);
  }
  if (!html.includes(`href="${REDIRECT_TARGET}"`) && !html.includes('href="raw-vs-virgin-remy-human-hair.html"')) {
    fail(`${REDIRECT_STUB}: missing visible fallback link`);
  }
  if (/<script[\s>]/i.test(html) && !html.includes("application/ld+json")) {
    fail(`${REDIRECT_STUB}: redirect must not rely on a JavaScript-only trap`);
  }
}

function pagePathFromHref(fromFile, href) {
  const cleaned = href.split("#")[0].split("?")[0];
  if (!cleaned || /^(https?:|mailto:|tel:)/i.test(cleaned)) return null;
  let rel;
  if (cleaned.startsWith("/")) rel = cleaned.slice(1);
  else rel = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), cleaned));
  if (rel.endsWith("/")) rel += "index.html";
  if (!rel.endsWith(".html") && fs.existsSync(path.join(ROOT, rel, "index.html"))) rel = `${rel}/index.html`;
  return rel;
}

function contextualMain(html) {
  const mainMatch = html.match(/<main[\s\S]*?<\/main>/i);
  let main = mainMatch ? mainMatch[0] : html;
  main = main.replace(/<section[^>]*id="(?:b2b-buying-guides|wholesale-buyer-solutions|core-wholesale-pages|buyer-guides|b2b-sourcing-pages|b2b-phase4-guides)"[\s\S]*?<\/section>/gi, "");
  main = main.replace(/<a class="card card-link"[\s\S]*?<\/a>/gi, "");
  main = main.replace(/<a class="photo-card"[\s\S]*?<\/a>/gi, "");
  main = main.replace(/<div class="btn-row"[\s\S]*?<\/div>/gi, "");
  return main;
}

function checkContextualLinks() {
  for (const target of UNINDEXED_COMMERCIAL) {
    const sources = new Set();
    for (const source of INDEXED_PAGES) {
      const html = fs.readFileSync(path.join(ROOT, source), "utf8");
      const main = contextualMain(html);
      for (const match of main.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/gi)) {
        const resolved = pagePathFromHref(source, match[1]);
        if (resolved === target) sources.add(source);
      }
    }
    if (sources.size < 3) {
      fail(`${target}: only ${sources.size} contextual body links from distinct indexed pages (need >= 3)`);
    }
  }
}

function checkKeywordReminders() {
  for (const [keyword, file] of KEYWORD_PAGE_MAP) {
    const html = fs.readFileSync(path.join(ROOT, file), "utf8").toLowerCase();
    if (!html.includes(keyword)) {
      reminders.push(`${file}: target keyword "${keyword}" is missing`);
    }
  }
}

if (CONTENT_PAGES.length !== 29) {
  fail(`Checker is configured for ${CONTENT_PAGES.length} pages, expected 29`);
}

for (const file of CONTENT_PAGES) {
  if (!fs.existsSync(path.join(ROOT, file))) fail(`missing content page ${file}`);
  else checkPage(file);
}
checkAllHtmlJsonLd();
checkPartialsNoindex();
checkSitemap();
checkRedirectStub();
if (CONTENT_PAGES.every((file) => fs.existsSync(path.join(ROOT, file)))) {
  checkContextualLinks();
  checkKeywordReminders();
}

if (failures.length) {
  console.error(`SEO check failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}

console.log("SEO check passed for 29 content pages + 1 redirect stub.");
console.log(" - title length <= 60");
console.log(" - meta description length 140-155");
console.log(" - JSON-LD parses");
console.log(" - no Product JSON-LD");
console.log(" - FAQ JSON-LD matches the visible FAQ");
console.log(" - content pages are index, follow; partials are noindex, nofollow");
console.log(" - local links and image/srcset paths resolve");
console.log(" - red-line terms: 0 hits");
console.log(" - sitemap has 29 URLs and excludes the merged guide");
console.log(" - redirect stub uses instant refresh, canonical, and noindex, follow");
console.log(" - unindexed commercial pages have >= 3 contextual indexed-page links");
if (reminders.length) {
  console.log("Keyword reminders:");
  for (const reminder of reminders) console.log(` - ${reminder}`);
}
