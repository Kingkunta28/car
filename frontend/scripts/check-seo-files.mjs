// Validates the generated sitemap.xml and robots.txt against the router, the
// vehicle catalogue and the pages' own <Seo> settings. Run: npm run test:seo
// Pass a built dist/ directory to also check the emitted files: npm run test:seo -- dist
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildRobots, buildSitemap, sitemapEntries } from "./seo-files.mjs";
import { PRODUCTION_SITE_URL, PUBLIC_PAGES } from "../src/data/sitePages.js";
import { DEFAULT_VEHICLES } from "../src/data/vehicles.js";

const src = path.resolve("src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8");
const sitemap = buildSitemap(PRODUCTION_SITE_URL);
const entries = sitemapEntries(PRODUCTION_SITE_URL);
const locs = entries.map((entry) => entry.loc);

// XML structure and protocol.
assert.ok(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
assert.ok(sitemap.trimEnd().endsWith("</urlset>"));
assert.equal((sitemap.match(/<url>/g) || []).length, entries.length);
assert.ok(!/<priority>|<changefreq>/.test(sitemap), "no priority/changefreq");
assert.ok(Buffer.byteLength(sitemap) < 50 * 1024 * 1024 && entries.length <= 50_000);

// Canonical URLs only.
assert.equal(new Set(locs).size, locs.length, "no duplicate URLs");
for (const loc of locs) {
  const url = new URL(loc);
  assert.equal(url.origin, "https://mambocarhire.com", loc);
  assert.ok(!url.search && !url.hash, `no query or fragment: ${loc}`);
  assert.ok(url.pathname === "/" || !url.pathname.endsWith("/"), `no trailing slash: ${loc}`);
  assert.ok(!/localhost|vercel\.app|onrender\.com|api\.|www\.|\d+\.\d+\.\d+\.\d+/.test(loc), loc);
}

// Private and noindex areas never appear.
for (const loc of locs) assert.ok(!/\/(admin|booking\/|invoice|payment|api)/.test(new URL(loc).pathname), `private URL: ${loc}`);

// Every static page is a real route that renders <Seo path=...> without noindex.
const main = read("main.jsx");
const pages = ["pages/public/Home.jsx", "pages/public/Fleet.jsx", "pages/public/Booking.jsx", "pages/public/TransferService.jsx",
  "pages/public/InfoPages.jsx"].map(read).join("\n");
for (const { path: page } of PUBLIC_PAGES) {
  if (page !== "/") assert.ok(main.includes(`path="${page.slice(1)}"`), `route exists: ${page}`);
  assert.ok(pages.includes(`path="${page}"`), `page declares canonical path ${page}`);
}
// A page that declares noindex must not be listed.
for (const file of ["pages/public/Confirmation.jsx", "pages/public/ManageBooking.jsx", "pages/public/PaymentReturn.jsx", "pages/admin/AdminShell.jsx"]) {
  assert.ok(read(file).includes("noindex"), `${file} is noindex`);
}

// One URL per catalogue vehicle, using the /fleet/:slug route and its canonical path.
assert.ok(main.includes('path="fleet/:slug"'));
assert.ok(read("pages/public/VehicleDetail.jsx").includes("path={`/fleet/${v.slug}`}"));
const vehicleLocs = locs.filter((loc) => loc.includes("/fleet/"));
assert.equal(vehicleLocs.length, new Set(DEFAULT_VEHICLES.map((v) => v.slug)).size);
for (const v of DEFAULT_VEHICLES) assert.ok(locs.includes(`https://mambocarhire.com/fleet/${v.slug}`), v.slug);

// lastmod only where the page states its own date, in W3C (ISO 8601) date format.
for (const entry of entries) if (entry.lastmod) assert.match(entry.lastmod, /^\d{4}-\d{2}-\d{2}$/);
assert.deepEqual(entries.filter((e) => e.lastmod).map((e) => new URL(e.loc).pathname), ["/privacy", "/terms"]);

// XML escaping.
assert.ok(buildSitemap("https://example.com/a&b").includes("https://example.com/a&amp;b/fleet"));

// robots.txt
const robots = buildRobots(PRODUCTION_SITE_URL);
assert.match(robots, /^User-agent: \*\nAllow: \/\n/);
assert.ok(robots.includes("\nSitemap: https://mambocarhire.com/sitemap.xml\n"));
for (const line of robots.split("\n").filter((l) => l.startsWith("Disallow:"))) {
  const blocked = line.slice(9).trim();
  for (const loc of locs) assert.ok(!new URL(loc).pathname.startsWith(blocked), `${loc} blocked by ${line}`);
  for (const asset of ["/assets/", "/images/", "/mambo-og-image.jpg", "/book"]) {
    assert.ok(!asset.startsWith(blocked), `${asset} blocked by ${line}`);
  }
}

// Optional: the files emitted by `vite build`.
const dist = process.argv[2];
if (dist) {
  const built = (name) => fs.readFileSync(path.join(dist, name), "utf8");
  assert.equal(built("sitemap.xml"), sitemap, "dist/sitemap.xml matches the production build");
  assert.equal(built("robots.txt"), robots, "dist/robots.txt matches the production build");
  console.log(`Checked ${dist}/sitemap.xml and ${dist}/robots.txt.`);
}

console.log(`SEO file checks passed: ${entries.length} URLs (${entries.length - vehicleLocs.length} pages, ${vehicleLocs.length} vehicles).`);
