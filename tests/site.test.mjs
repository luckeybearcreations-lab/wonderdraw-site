import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import test from "node:test";

const pub = new URL("../public/", import.meta.url);
const pages = (await readdir(pub)).filter((f) => f.endsWith(".html"));
const read = (f) => readFile(new URL(f, pub), "utf8");

test("every page has a title, description and canonical URL", async () => {
  for (const file of pages) {
    const html = await read(file);
    assert.match(html, /<title>[^<]+<\/title>/, file);
    assert.match(html, /<meta name="description" content="[^"]+">/, file);
    assert.match(html, /<link rel="canonical" href="https:\/\/(wonderdraw\.net|wonderdraw\.shopluckybears\.com)\/[^"]*">/, file);
  }
});

test("internal links point at pages that exist", async () => {
  for (const file of pages) {
    const html = await read(file);
    for (const [, href] of html.matchAll(/href="(\/[^"#?]*)/g)) {
      if (href === "/") continue;
      const target = href.slice(1);
      const candidates = [target, `${target}.html`];
      const found = await Promise.any(candidates.map((c) => access(new URL(c, pub)))).then(() => true, () => false);
      assert.ok(found, `${file} links to missing ${href}`);
    }
  }
});

test("no MadeThis or old platform leftovers", async () => {
  for (const file of [...pages, "site.js"]) {
    assert.doesNotMatch(await read(file), /madethis|convex\.cloud/i, file);
  }
});

test("thank-you and 404 pages stay out of search", async () => {
  assert.match(await read("thanks.html"), /noindex/);
  assert.match(await read("404.html"), /noindex/);
  assert.doesNotMatch(await read("index.html"), /noindex/);
});

test("every package button goes to its /go/ checkout link", async () => {
  const html = await read("index.html");
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  for (const key of ["spark", "reveal", "bundle", "club"]) {
    assert.match(html, new RegExp(`href="/go/${key}"`), key);
    assert.match(worker, new RegExp(`${key}: "https://buy\\.stripe\\.com/`), key);
  }
});

test("Stripe links in the worker are real Payment Links", async () => {
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  const links = [...worker.matchAll(/"(https:\/\/(?:buy|checkout)\.stripe\.com\/[^"]*)"/g)];
  assert.ok(links.length >= 4, "expected the package and gift Payment Links");
  for (const [, link] of links) assert.match(link, /^https:\/\/(buy|checkout)\.stripe\.com\/[A-Za-z0-9]+$/);
});

test("every page links back to Gus' card with the home badge", async () => {
  await access(new URL("home-badge.webp", pub));
  for (const file of pages) {
    const html = await read(file);
    assert.match(html, /<a class="gus-home-badge" href="https:\/\/www\.shopluckybears\.com\/gus" aria-label="Back to Gus' card" title="Back to Gus' card"><img src="\/home-badge\.webp" alt=""/, file);
  }
});

test("Club is $19/month with a $6 first month (CLUB6) that auto-expires Dec 31 2026 11:59 PM CT", async () => {
  const html = await read("index.html");
  const club = await read("club.html");
  const js = await read("site.js");
  const worker = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(html, /<div class="notice" data-until="2027-01-01T05:59:00Z">/);
  assert.match(html, /Club's first month is <b>\$6<\/b> through Dec 31\./);
  assert.match(html, /<p class="price">\$19 <small>\/ month<\/small><\/p>/);
  assert.match(html, /<p data-until="2027-01-01T05:59:00Z">First month <b>\$6<\/b> through Dec 31\. The code <span class="coupon">CLUB6<\/span>/);
  assert.match(club, /href="\/go\/club">Join for \$19\/month<\/a>/);
  assert.equal(new Date("2027-01-01T05:59:00Z").toISOString(), "2027-01-01T05:59:00.000Z");
  assert.match(worker, /const CLUB6_ENDS = Date\.parse\("2027-01-01T05:59:00Z"\);/);
  assert.match(js, /if \(now > Date\.parse\(el\.getAttribute\("data-until"\)\)\) el\.hidden = true;/);
});
