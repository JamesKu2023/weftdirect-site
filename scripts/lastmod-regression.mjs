#!/usr/bin/env node
/**
 * Regression: a committed src-only page change must not leave sitemap lastmod
 * on the older published HTML commit date.
 *
 * Reproduces:
 *   published quality-policy.html last commit date = 2026-12-20
 *   sitemap lastmod seed = 2026-12-20
 *   src/quality-policy.html content commit date = 2026-12-30
 *   contact.html lastmod seed = 2026-12-27 and is otherwise unchanged
 *
 * After node scripts/build.mjs:
 *   quality-policy lastmod must be 2026-12-30
 *   contact lastmod must stay 2026-12-27
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(cwd, command, args, env = {}) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function git(cwd, args, env = {}) {
  return run(cwd, "git", args, env);
}

function copyRepo(target) {
  fs.cpSync(ROOT, target, {
    recursive: true,
    filter: (source) => {
      const rel = path.relative(ROOT, source);
      return rel !== ".git" && !rel.startsWith(`.git${path.sep}`);
    },
  });
  fs.cpSync(path.join(ROOT, ".git"), path.join(target, ".git"), { recursive: true });
}

function setSitemapLastmod(repo, loc, lastmod) {
  const sitemapPath = path.join(repo, "sitemap.xml");
  const xml = fs.readFileSync(sitemapPath, "utf8");
  const next = xml.replace(
    new RegExp(`(<loc>${loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>\\s*<lastmod>)(.*?)(</lastmod>)`),
    `$1${lastmod}$3`
  );
  if (next === xml) throw new Error(`Could not seed lastmod for ${loc}`);
  fs.writeFileSync(sitemapPath, next);
}

function sitemapLastmod(repo, loc) {
  const xml = fs.readFileSync(path.join(repo, "sitemap.xml"), "utf8");
  const match = xml.match(
    new RegExp(`<loc>${loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</loc>\\s*<lastmod>(.*?)</lastmod>`)
  );
  if (!match) throw new Error(`Missing sitemap entry for ${loc}`);
  return match[1];
}

function commitAll(repo, message, date) {
  git(repo, ["add", "-A"]);
  git(repo, ["commit", "-m", message], {
    GIT_AUTHOR_DATE: `${date}T12:00:00Z`,
    GIT_COMMITTER_DATE: `${date}T12:00:00Z`,
  });
}

function main() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "weftdirect-lastmod-"));
  try {
    copyRepo(repo);
    git(repo, ["config", "user.name", "Lastmod Regression"]);
    git(repo, ["config", "user.email", "lastmod-regression@example.com"]);
    git(repo, ["checkout", "-B", "lastmod-regression"]);

    const publishedDate = git(repo, ["log", "-1", "--format=%cs", "--", "quality-policy.html"]);
    if (publishedDate !== "2026-12-20") {
      const htmlPath = path.join(repo, "quality-policy.html");
      fs.writeFileSync(htmlPath, `${fs.readFileSync(htmlPath, "utf8")}<!-- lastmod-published-seed -->\n`);
      commitAll(repo, "Seed published quality-policy date", "2026-12-20");
    }

    setSitemapLastmod(repo, "https://weftdirect.com/quality-policy.html", "2026-12-20");
    setSitemapLastmod(repo, "https://weftdirect.com/contact.html", "2026-12-27");
    commitAll(repo, "Seed sitemap lastmod values", "2026-12-20");

    const srcPath = path.join(repo, "src/quality-policy.html");
    fs.writeFileSync(
      srcPath,
      fs.readFileSync(srcPath, "utf8").replace("</html>\n", "<!-- lastmod-src-only-change -->\n</html>\n")
    );
    commitAll(repo, "Change only src/quality-policy.html", "2026-12-30");

    const publishedAfterSrc = git(repo, ["log", "-1", "--format=%cs", "--", "quality-policy.html"]);
    const srcAfterSrc = git(repo, ["log", "-1", "--format=%cs", "--", "src/quality-policy.html"]);
    if (publishedAfterSrc !== "2026-12-20") {
      throw new Error(`Expected published quality-policy.html date 2026-12-20, got ${publishedAfterSrc}`);
    }
    if (srcAfterSrc !== "2026-12-30") {
      throw new Error(`Expected src/quality-policy.html date 2026-12-30, got ${srcAfterSrc}`);
    }

    run(repo, "node", ["scripts/build.mjs"]);

    const qualityLastmod = sitemapLastmod(repo, "https://weftdirect.com/quality-policy.html");
    const contactLastmod = sitemapLastmod(repo, "https://weftdirect.com/contact.html");
    const publishedHtml = fs.readFileSync(path.join(repo, "quality-policy.html"), "utf8");

    if (!publishedHtml.includes("<!-- lastmod-src-only-change -->")) {
      throw new Error("Build did not rewrite quality-policy.html from the src-only change");
    }
    if (qualityLastmod !== "2026-12-30") {
      throw new Error(
        `src-only change left quality-policy lastmod at ${qualityLastmod}; expected 2026-12-30 from src/quality-policy.html`
      );
    }
    if (contactLastmod !== "2026-12-27") {
      throw new Error(`Unchanged contact.html lastmod moved to ${contactLastmod}; expected 2026-12-27`);
    }

    console.log("Lastmod regression passed.");
    console.log(" - src-only quality-policy change updated lastmod to 2026-12-30");
    console.log(" - unchanged contact.html kept lastmod 2026-12-27");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
}

main();
