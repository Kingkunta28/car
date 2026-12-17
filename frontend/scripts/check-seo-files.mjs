// Validates the generated sitemap.xml and robots.txt against the router, the
// vehicle catalogue and the pages' own <Seo> settings. Run: npm run test:seo
// Pass a built dist/ directory to also check the emitted files: npm run test:seo -- dist
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildRobots, buildSitemap, sitemapEntries } from "./seo-files.mjs";
import { APP_SHELL_PREFIXES, CONTENT_UPDATED, LANDING_UPDATED, LEGAL_UPDATED, PRODUCTION_SITE_URL, PUBLIC_PAGES } from "../src/data/sitePages.js";
import { LANDING_PATHS, fleetFacts, landingPages, metaForPath, splitLinks, vehicleGuide } from "../src/data/seoContent.js";
import { prerenderPages } from "./prerender.mjs";
import { createAppRenderer } from "./ssr-render.mjs";
import { DEFAULT_VEHICLES } from "../src/data/vehicles.js";

const src = path.resolve("src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8");
const sitemap = buildSitemap(PRODUCTION_SITE_URL);
const entries = sitemapEntries(PRODUCTION_SITE_URL);
const locs = entries.map((entry) => entry.loc);

// XML structure and protocol.
assert.ok(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'));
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
const main = read("App.jsx");
const pages = ["pages/public/Home.jsx", "pages/public/Fleet.jsx", "pages/public/Booking.jsx", "pages/public/TransferService.jsx",
  "pages/public/InfoPages.jsx"].map(read).join("\n");
assert.ok(main.includes("LANDING_PATHS.map((path) => ({ path: path.slice(1)"), "landing routes are generated from LANDING_PATHS");
for (const { path: page } of PUBLIC_PAGES) {
  if (LANDING_PATHS.includes(page)) continue;
  if (page !== "/") assert.ok(main.includes(`path: "${page.slice(1)}"`), `route exists: ${page}`);
  assert.ok(pages.includes(`path="${page}"`), `page declares canonical path ${page}`);
}
assert.deepEqual(LANDING_PATHS.filter((page) => !PUBLIC_PAGES.some((p) => p.path === page)), [], "every landing page is in the sitemap");
// A page that declares noindex must not be listed.
for (const file of ["pages/public/Confirmation.jsx", "pages/public/ManageBooking.jsx", "pages/public/PaymentReturn.jsx", "pages/admin/AdminShell.jsx"]) {
  assert.ok(read(file).includes("noindex"), `${file} is noindex`);
}

// One URL per catalogue vehicle, using the /fleet/:slug route and its canonical path.
assert.ok(main.includes('path: "fleet/:slug"'));
assert.ok(read("pages/public/VehicleDetail.jsx").includes("path={`/fleet/${v.slug}`}"));
const vehicleLocs = locs.filter((loc) => loc.includes("/fleet/"));
assert.equal(vehicleLocs.length, new Set(DEFAULT_VEHICLES.map((v) => v.slug)).size);
for (const v of DEFAULT_VEHICLES) assert.ok(locs.includes(`https://mambocarhire.com/fleet/${v.slug}`), v.slug);

// lastmod only where the page states its own date, in W3C (ISO 8601) date format.
for (const entry of entries) if (entry.lastmod) assert.match(entry.lastmod, /^\d{4}-\d{2}-\d{2}$/);
const CONTENT_PAGES = ["/transfer", "/before-you-rent", "/about"];
for (const entry of entries.filter((e) => e.lastmod)) {
  const page = new URL(entry.loc).pathname;
  const source = LANDING_PATHS.includes(page) ? LANDING_UPDATED
    : CONTENT_PAGES.includes(page) || page.startsWith("/fleet/") ? CONTENT_UPDATED : LEGAL_UPDATED;
  assert.equal(entry.lastmod, source, `lastmod source for ${page}`);
}
assert.deepEqual(entries.filter((e) => e.lastmod && !e.loc.includes("/fleet/")).map((e) => new URL(e.loc).pathname),
  [...CONTENT_PAGES, "/privacy", "/terms", ...LANDING_PATHS]);
assert.ok(!entries.some((e) => e.lastmod > new Date().toISOString().slice(0, 10)), "no lastmod in the future");

// Image sitemap: each vehicle page lists its own photos, as absolute URLs of real files.
assert.ok(sitemap.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
for (const entry of entries.filter((e) => e.loc.includes("/fleet/"))) {
  assert.ok(entry.images?.length >= 1, `images for ${entry.loc}`);
  for (const image of entry.images) {
    assert.ok(image.startsWith("https://mambocarhire.com/images/"), image);
    assert.ok(fs.existsSync(path.join("public", new URL(image).pathname)), `image file exists: ${image}`);
  }
}
assert.ok(!entries.some((e) => !e.loc.includes("/fleet/") && e.images), "only vehicle pages list images");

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
// Only the unlinked staff area is blocked; the linked guest pages ("My booking")
// must stay crawlable so Google sees their noindex instead of indexing a bare URL.
assert.deepEqual(robots.split("\n").filter((l) => l.startsWith("Disallow:")), ["Disallow: /admin"]);
const htaccess = fs.readFileSync(path.resolve("public/.htaccess"), "utf8");
assert.match(htaccess, /<FilesMatch "\^\(app\|404\)\\\.html\$">\s*Header always set X-Robots-Tag "noindex, nofollow"/, "noindex header on the app shell and 404 page");
assert.equal((htaccess.match(/X-Robots-Tag/g) || []).length, 1, "no X-Robots-Tag anywhere else (public pages)");

// ---------------------------------------------------------------- metadata
const metas = locs.map((loc) => [new URL(loc).pathname, metaForPath(new URL(loc).pathname)]);
for (const [page, meta] of metas) {
  assert.ok(meta?.title && meta?.description, `metadata for ${page}`);
  assert.ok(meta.title.length <= 80, `title too long (${meta.title.length}): ${page}`);
  assert.ok(meta.description.length >= 70 && meta.description.length <= 175, `description length ${meta.description.length}: ${page}`);
}
assert.equal(new Set(metas.map(([, m]) => m.title)).size, metas.length, "titles are unique");
assert.equal(new Set(metas.map(([, m]) => m.description)).size, metas.length, "descriptions are unique");

// ------------------------------------------------------ factual claims in copy
// Landing and homepage copy say "all automatic" and "air conditioning"; the
// catalogue must still say so, or the copy needs rewriting.
assert.ok(fleetFacts.allAutomatic, "copy claims every car is automatic");
assert.ok(fleetFacts.allAirConditioned, "copy claims every car has air conditioning");
const copy = JSON.stringify(landingPages()) + JSON.stringify(metas);
assert.ok(!/\$\d+\.00\b/.test(copy), "prices are written without .00");
assert.ok(copy.includes(`from $${fleetFacts.minPrice} a day`), "lowest price comes from the catalogue");
// "Car rental agency" is the primary Google Business Profile category.
const homeMeta = metaForPath("/");
assert.ok(homeMeta.title.includes("Car Rental Agency in Zanzibar"), "homepage title names the GBP category");
assert.ok(/car rental agency/i.test(homeMeta.description) && homeMeta.description.includes("Zanzibar"), "homepage description names the GBP category");
for (const page of landingPages()) {
  assert.ok(page.vehicles.list.length >= 3, `${page.path} lists cars`);
  assert.ok(page.faqs.length >= 4, `${page.path} has FAQs`);
  for (const link of page.related) assert.ok(link.to !== page.path, `${page.path} links elsewhere`);
}
assert.ok(!/review|rating|stars|best-rated|#1|number one/i.test(copy), "no ratings or superlative claims in SEO copy");

// Vehicle guides: one per car, linking only to real public pages, with the
// comparisons they make still true of the catalogue.
const bySlug = Object.fromEntries(DEFAULT_VEHICLES.map((v) => [v.slug, v]));
const fourByFour = DEFAULT_VEHICLES.filter((v) => v.category === "4X4");
const cheapest4x4 = Math.min(...fourByFour.map((v) => Number(v.price_per_day)));
for (const v of DEFAULT_VEHICLES) {
  const guide = vehicleGuide(v);
  assert.ok(guide && guide.paragraphs.length >= 2, `guide for ${v.slug}`);
  const text = guide.paragraphs.join(" ");
  assert.ok(text.split(/\s+/).length >= 70, `guide for ${v.slug} has substance`);
  assert.ok(!/review|rating|stars|best-rated|#1|number one|guarantee/i.test(text), `no unverifiable claims: ${v.slug}`);
  for (const part of guide.paragraphs.flatMap(splitLinks).filter((x) => typeof x !== "string")) {
    assert.ok(part.to !== `/fleet/${v.slug}`, `${v.slug} links elsewhere`);
    assert.ok(locs.includes(`${PRODUCTION_SITE_URL}${part.to}`), `${v.slug} guide links to a public page: ${part.to}`);
  }
  if (/four-wheel drive/i.test(text)) assert.ok(v.features.includes("Four-wheel drive") || v.category === "4X4", `${v.slug} is a 4x4`);
}
assert.equal(fleetFacts.cheapest.slug, "toyota-ist-2018", "the IST guide calls it our lowest-priced car");
assert.equal(Number(bySlug["toyota-land-cruiser-prado-2020"].price_per_day), fleetFacts.maxPrice, "the 2020 Prado guide calls it the top of the range");
for (const slug of ["suzuki-escudo-2019", "suzuki-escudo-grand-vitara"]) {
  assert.equal(Number(bySlug[slug].price_per_day), cheapest4x4, `${slug} is the lowest-priced 4x4`);
}
assert.ok(Number(bySlug["toyota-land-cruiser-prado-classic"].price_per_day) < Number(bySlug["toyota-land-cruiser-prado-2020"].price_per_day));
assert.ok(Number(bySlug["toyota-ist-2018"].price_per_day) < Number(bySlug["nissan-juke-2018"].price_per_day), "the IST is cheaper than the Juke");
assert.ok(bySlug["toyota-rav4-2018"].passenger_capacity === 5 && bySlug["toyota-alphard"].passenger_capacity === 6);

// ------------------------------------------------------------ prerendered HTML
// The page bodies are the real app, rendered by src/entry-server.jsx (bundled
// with the project's Vite config, as in the production build).
const template = '<!doctype html><html lang="en"><head><!-- seo:start x seo:end --></head><body><div id="root"><!-- prerender:body --></div></body></html>';
const renderer = await createAppRenderer({ root: process.cwd(), mode: "production", configFile: path.resolve("vite.config.js") });
const HOURS_TEXT = JSON.parse(fs.readFileSync(new URL("../src/locales/en/translation.json", import.meta.url), "utf8")).hours.allWeek;
const rendered = await prerenderPages({ template, siteUrl: PRODUCTION_SITE_URL, heroPoster: "/assets/hero-poster-x.webp", renderApp: renderer.render })
  .finally(() => renderer.close());
const count = (html, re) => (html.match(re) || []).length;
const knownPath = (href) => {
  const url = new URL(href, PRODUCTION_SITE_URL);
  if (url.origin !== PRODUCTION_SITE_URL) return true;
  // Private app routes (noindex, e.g. "My booking" in the header) are real pages too.
  if (APP_SHELL_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))) return true;
  return locs.includes(`${PRODUCTION_SITE_URL}${url.pathname}`) || url.pathname === "/";
};
const inbound = new Map(locs.map((loc) => [new URL(loc).pathname, 0]));
for (const { path: page, file, html } of rendered) {
  if (page == null) {
    assert.ok(html.includes('content="noindex, nofollow"') && !html.includes('rel="canonical"'), `${file} is a noindex shell`);
    continue;
  }
  assert.equal(count(html, /<title[\s>]/g), 1, `one title: ${page}`);
  assert.equal(count(html, /rel="canonical"/g), 1, `one canonical: ${page}`);
  assert.ok(html.includes(`rel="canonical" href="${PRODUCTION_SITE_URL}${page}"`), `self-referencing canonical: ${page}`);
  assert.equal(count(html, /<h1[\s>]/g), 1, `one h1: ${page}`);
  assert.ok(!html.includes("noindex"), `indexable: ${page}`);
  // The visible page is the real app (header, page, footer), not a placeholder document.
  assert.ok(html.includes('<div id="root"><!--$--><div class="flex min-h-dvh flex-col"><header data-site-header'), `app markup prerendered: ${page}`);
  const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
  assert.equal(ld.length, 1, `one JSON-LD block: ${page}`);
  const graph = JSON.parse(ld[0][1])["@graph"];
  assert.ok(graph.some((node) => node["@type"] === "WebPage" && node.url === `${PRODUCTION_SITE_URL}${page}`), `WebPage node: ${page}`);
  assert.ok(!JSON.stringify(graph).match(/aggregateRating|"review"/), `no invented ratings or reviews: ${page}`);
  // One business node per page, with the Google Business Profile hours (open 24 hours, every day).
  const businesses = graph.filter((node) => /AutoRental|LocalBusiness/.test(String(node["@type"])));
  assert.equal(businesses.length, 1, `one business node: ${page}`);
  assert.deepEqual(businesses[0].openingHoursSpecification, [{ "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "00:00", closes: "23:59" }], `24/7 hours: ${page}`);
  assert.ok(html.includes(HOURS_TEXT), `opening hours visible: ${page}`);
  for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
    if (/^(tel:|mailto:|https:\/\/wa\.me\/|#)/.test(href)) continue;
    assert.ok(knownPath(href.replace(/&amp;/g, "&")), `${page} links to unknown page ${href}`);
    const target = new URL(href.replace(/&amp;/g, "&"), PRODUCTION_SITE_URL).pathname;
    if (target !== page && inbound.has(target)) inbound.set(target, inbound.get(target) + 1);
  }
}
for (const [page, links] of inbound) assert.ok(page === "/" || links > 0, `orphan page: ${page}`);
assert.equal(rendered.filter((r) => r.path).length, locs.length, "one prerendered file per sitemap URL");

// Duplicate content: share of a page's 6-word phrases (inside <main>) that also
// appear on another page. /about used to be 67% homepage text and the Escudo
// pages 83% the same; Google then picks its own canonical or skips indexing.
const phrases = (html) => {
  const words = (html.match(/<main[\s\S]*<\/main>/)?.[0] || html).replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ").toLowerCase().split(/\W+/).filter(Boolean);
  const set = new Set();
  for (let i = 0; i + 6 <= words.length; i++) set.add(words.slice(i, i + 6).join(" "));
  return set;
};
const shingles = rendered.filter((r) => r.path).map((r) => ({ path: r.path, set: phrases(r.html) }));
for (const a of shingles) {
  for (const b of shingles) {
    if (a === b) continue;
    let shared = 0;
    for (const phrase of a.set) if (b.set.has(phrase)) shared++;
    const share = shared / a.set.size;
    // Vehicle pages share their template (specs, rental conditions, related cars).
    // Other pages may share vehicle cards (/fleet's cards also appear on the
    // homepage and landing pages) but not their copy. /about gets its own text.
    const limit = a.path.startsWith("/fleet/") && b.path.startsWith("/fleet/") ? 0.65
      : a.path === "/about" ? 0.1 : 0.4;
    assert.ok(share < limit, `${a.path} repeats ${Math.round(share * 100)}% of ${b.path}`);
  }
}

// Optional: the files emitted by `vite build`.
const dist = process.argv[2];
if (dist) {
  const built = (name) => fs.readFileSync(path.join(dist, name), "utf8");
  assert.equal(built("sitemap.xml"), sitemap, "dist/sitemap.xml matches the production build");
  assert.equal(built("robots.txt"), robots, "dist/robots.txt matches the production build");
  for (const { file } of rendered) assert.ok(fs.existsSync(path.join(dist, file)), `built: ${file}`);
  const home = built("index.html");
  assert.ok(home.includes('rel="preload" as="image" href="/assets/hero-poster-'), "homepage preloads the hero image");
  // First paint needs no third-party stylesheet: the brand fonts are self-hosted and preloaded.
  assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(home), "no render-blocking Google Fonts stylesheet");
  assert.equal(count(home, /<link rel="preload" as="font" type="font\/woff2" href="\/assets\/[\w-]+\.woff2" crossorigin(="")?>/g), 3, "latin brand fonts are preloaded");
  assert.equal(count(home, /<link rel="stylesheet"[^>]*href="\/assets\/index-[\w-]+\.css">/g), 1, "one render-blocking app stylesheet in <head>");
  assert.ok(home.indexOf('rel="stylesheet"') < home.indexOf("</head>"), "stylesheet is in <head>");
  assert.ok(/<script type="module" crossorigin src="\/assets\/index-[\w-]+\.js">/.test(home), "built page loads the app bundle");
  console.log(`Checked ${dist}/sitemap.xml, robots.txt and ${rendered.length} prerendered HTML files.`);
}

console.log(`SEO file checks passed: ${entries.length} URLs (${entries.length - vehicleLocs.length} pages, ${vehicleLocs.length} vehicles).`);
