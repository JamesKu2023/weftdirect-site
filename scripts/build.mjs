#!/usr/bin/env node
/**
 * Zero-dependency static build for GitHub Pages.
 *
 * Reads src/ page bodies plus partials/ chrome, writes deployable HTML at the
 * repo root, and updates sitemap lastmod from git history.
 *
 * GitHub Pages serves the committed HTML directly. This script is a local/CI
 * maintenance step; Pages does not need to run it.
 *
 * Sitemap lastmod:
 *   git log -1 --format=%cs -- <file>
 * A URL is updated only when that page's generated HTML actually changed.
 * The new lastmod is the newest git commit date among the published page and
 * the sources that generate it: src/<page>, plus a shared partial only when
 * that partial changed after the published page was last committed.
 * Unchanged pages keep the previous sitemap value.
 *
 * Shallow-clone fallback:
 *   If the repository is shallow, git log cannot see the real last change for
 *   each file. In that case the existing sitemap lastmod is kept and no date
 *   is invented. Use fetch-depth: 0 in CI when lastmod should be refreshed.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { renderRelatedGuides } from "../partials/related-guides.mjs";
import { stripPartialNoindex } from "./partial-noindex.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITEMAP_PATH = path.join(ROOT, "sitemap.xml");

function read(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function writeIfChanged(filePath, contents) {
  const previous = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
  if (previous === contents) return false;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, contents);
  return true;
}

function currentAttr(isCurrent) {
  return isCurrent ? ' aria-current="page"' : "";
}

function renderHeader(page) {
  const template = stripPartialNoindex(read(path.join(ROOT, "partials/header.html")));
  const current = page.header.current;
  return template
    .replaceAll("{{assetPrefix}}", page.header.assetPrefix)
    .replaceAll("{{pathPrefix}}", page.header.pathPrefix)
    .replaceAll("{{quoteHref}}", page.header.quoteHref)
    .replaceAll("{{homeCurrent}}", currentAttr(current === "home"))
    .replaceAll("{{catalogCurrent}}", currentAttr(current === "catalog"))
    .replaceAll("{{calculatorCurrent}}", currentAttr(current === "calculator"))
    .replaceAll("{{qualityCurrent}}", currentAttr(current === "quality"))
    .replaceAll("{{contactCurrent}}", currentAttr(current === "contact"))
    .replaceAll("{{quoteCurrent}}", currentAttr(current === "quote"))
    .replace(/\n$/, "");
}

function renderFooter(page) {
  const template = stripPartialNoindex(read(path.join(ROOT, "partials/footer.html")));
  const guidesHtml = page.footer.guides
    .map((guide) => `            <li><a href="${guide.href}">${guide.label}</a></li>`)
    .join("\n");
  return template
    .replaceAll("{{indent}}", page.footer.indent)
    .replaceAll("{{assetPrefix}}", page.footer.assetPrefix)
    .replaceAll("{{pathPrefix}}", page.footer.pathPrefix)
    .replaceAll("{{brandHtml}}", page.footer.brandHtml)
    .replaceAll("{{guidesHtml}}", guidesHtml)
    .replaceAll("{{contactQuoteHref}}", page.footer.contactQuoteHref)
    .replaceAll("{{copyright}}", page.footer.copyright)
    .replace(/\n$/, "");
}

function renderPage(page) {
  const srcPath = path.join(ROOT, "src", page.file);
  let html = read(srcPath);
  html = html.replace("<!-- include:header -->", renderHeader(page));
  html = html.replace("<!-- include:footer -->", renderFooter(page));
  html = html.replace(/<!-- include:related-guides:(\d+) -->/g, (_, index) =>
    stripPartialNoindex(renderRelatedGuides(page.file, Number(index)))
  );
  if (html.includes("<!-- include:")) {
    throw new Error(`Unresolved include left in ${page.file}`);
  }
  return html;
}

function git(args) {
  return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
}

function isShallowRepo() {
  try {
    return git(["rev-parse", "--is-shallow-repository"]) === "true";
  } catch {
    return true;
  }
}

function gitLastmod(file) {
  try {
    const date = git(["log", "-1", "--format=%cs", "--", file]);
    return date || null;
  } catch {
    return null;
  }
}

function gitLastCommit(file) {
  try {
    const line = git(["log", "-1", "--format=%H %cs", "--", file]);
    if (!line) return null;
    const [hash, date] = line.split(" ");
    return hash && date ? { hash, date } : null;
  } catch {
    return null;
  }
}

function newestDate(dates) {
  const valid = dates.filter(Boolean).sort();
  return valid.length ? valid[valid.length - 1] : null;
}

function fileChangedSince(file, sinceHash) {
  try {
    if (git(["status", "--porcelain", "--", file])) return true;
    if (!sinceHash) return Boolean(gitLastCommit(file));
    return Boolean(git(["diff", "--name-only", `${sinceHash}..HEAD`, "--", file]));
  } catch {
    return false;
  }
}

function generatingPartials(page) {
  const files = [
    "partials/header.html",
    "partials/footer.html",
    "partials/pages.json",
    "partials/related-guides.mjs",
  ];
  const relatedCount = Number(page.relatedCount) || 0;
  const safe = page.file.replaceAll("/", "__");
  for (let i = 0; i < relatedCount; i += 1) {
    files.push(path.join("partials/related-guides", `${safe}.${i}.html`));
  }
  return files;
}

function lastmodForChangedPage(page) {
  const published = gitLastCommit(page.file);
  const dates = [published?.date, gitLastmod(path.join("src", page.file))];
  for (const partial of generatingPartials(page)) {
    if (fileChangedSince(partial, published?.hash)) {
      dates.push(gitLastmod(partial));
    }
  }
  return newestDate(dates);
}

function parseSitemap(xml) {
  const entries = [];
  const blockRe = /<url>\s*<loc>(.*?)<\/loc>\s*<lastmod>(.*?)<\/lastmod>\s*<changefreq>(.*?)<\/changefreq>\s*<priority>(.*?)<\/priority>\s*<\/url>/g;
  let match;
  while ((match = blockRe.exec(xml))) {
    entries.push({
      loc: match[1],
      lastmod: match[2],
      changefreq: match[3],
      priority: match[4],
    });
  }
  return entries;
}

function renderSitemap(entries) {
  const body = entries
    .map(
      (entry) => `  <url>
    <loc>${entry.loc}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}

function updateSitemap(pages, publishedChanges) {
  const previousXml = fs.existsSync(SITEMAP_PATH) ? read(SITEMAP_PATH) : "";
  const previous = parseSitemap(previousXml);
  if (previous.length === 0) {
    throw new Error("Expected existing sitemap URLs before update, found 0");
  }
  const previousByLoc = new Map(previous.map((entry) => [entry.loc, entry]));
  const shallow = isShallowRepo();
  if (shallow) {
    console.log(
      "Sitemap lastmod fallback: git history is shallow, so existing lastmod values are kept and no dates are invented."
    );
  }

  const fallbackLastmod = newestDate(previous.map((entry) => entry.lastmod));
  const next = pages.map((page) => {
    const prev = previousByLoc.get(page.loc);
    let lastmod = prev?.lastmod || null;
    if (!shallow && (!prev || publishedChanges.has(page.file))) {
      const date = lastmodForChangedPage(page);
      if (date) lastmod = date;
      else if (prev) {
        console.log(
          `Sitemap lastmod fallback for ${page.file}: git log returned no date; keeping ${prev.lastmod}.`
        );
      }
    }
    if (!lastmod) {
      if (!fallbackLastmod) {
        throw new Error(`Sitemap is missing a lastmod for ${page.loc}`);
      }
      console.log(
        `Sitemap lastmod fallback for ${page.file}: using existing sitemap date ${fallbackLastmod}.`
      );
      lastmod = fallbackLastmod;
    }
    return {
      loc: page.loc,
      lastmod,
      changefreq: prev?.changefreq || "monthly",
      priority: prev?.priority || "0.5",
    };
  });

  if (next.length !== pages.length) {
    throw new Error(`Refusing to write a sitemap with ${next.length} URLs`);
  }
  const xml = renderSitemap(next);
  const changed = writeIfChanged(SITEMAP_PATH, xml);
  return { changed, entries: next, shallow };
}

function main() {
  const config = JSON.parse(read(path.join(ROOT, "partials/pages.json")));
  if (!Array.isArray(config.pages) || config.pages.length !== 29) {
    throw new Error("partials/pages.json must list all 29 content pages");
  }

  const publishedChanges = new Set();
  for (const page of config.pages) {
    const html = renderPage(page);
    const outPath = path.join(ROOT, page.file);
    const changed = writeIfChanged(outPath, html);
    if (changed) publishedChanges.add(page.file);
    console.log(`${changed ? "wrote" : "unchanged"} ${page.file}`);
  }

  const redirectSrc = path.join(ROOT, "src/virgin-vs-raw-remy-hair-wholesale-guide.html");
  const redirectOut = path.join(ROOT, "virgin-vs-raw-remy-hair-wholesale-guide.html");
  if (!fs.existsSync(redirectSrc)) {
    throw new Error("Missing redirect stub src/virgin-vs-raw-remy-hair-wholesale-guide.html");
  }
  const redirectChanged = writeIfChanged(redirectOut, read(redirectSrc));
  console.log(`${redirectChanged ? "wrote" : "unchanged"} virgin-vs-raw-remy-hair-wholesale-guide.html (redirect stub)`);

  const sitemap = updateSitemap(config.pages, publishedChanges);
  console.log(`${sitemap.changed ? "wrote" : "unchanged"} sitemap.xml`);
  console.log("Sitemap lastmod:");
  for (const entry of sitemap.entries) {
    console.log(`  ${entry.lastmod}  ${entry.loc}`);
  }
}

main();
