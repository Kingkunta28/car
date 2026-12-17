// HTTP-level SEO check of a running site: what a crawler actually receives.
//
//   node scripts/check-live-seo.mjs                          production (https://mambocarhire.com)
//   node scripts/check-live-seo.mjs --local http://127.0.0.1:8899
//       a local server (e.g. Apache with dist/ and its .htaccess); requests are
//       sent there with the production Host header, and X-Forwarded-Proto
//       stands in for HTTPS, so the redirect rules can be tested too.
//
// Options: --delay <ms> between requests (default 400; be gentle with
// production, its firewall blocks bursts), --quick to skip the link crawl.
//
// Checks, for every URL in sitemap.xml: HTTP 200, HTML, no X-Robots-Tag
// noindex, one title, a meta description, a self-referencing absolute
// canonical equal to the sitemap URL, robots meta "index", one H1, og:url,
// valid JSON-LD with a WebPage node for the URL, alt text on every image,
// unique titles and descriptions. Also: robots.txt and sitemap.xml content
// types and rules, one-hop 301s from http://, www., trailing-slash and
// /index.html variants to the canonical URL, every internal link resolving,
// query-string links canonicalised to their path, private routes noindex
// (meta and header), unknown URLs answering 404.
import http from "node:http";
import https from "node:https";

const CANONICAL_HOST = "mambocarhire.com";
const ORIGIN = `https://${CANONICAL_HOST}`;
const PRIVATE_ROUTES = ["/admin", "/admin/login", "/booking/manage", "/booking/confirmation", "/invoice", "/payment/return"];

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const local = option("--local", null);
const delay = Number(option("--delay", "400"));
const quick = args.includes("--quick");

const failures = [];
const notes = [];
const fail = (where, message) => failures.push(`${where}: ${message}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One request, no redirects followed. `scheme` and `host` are what the visitor typed. */
async function get(path, { scheme = "https", host = CANONICAL_HOST, method = "GET" } = {}) {
  await sleep(delay);
  const target = local ? new URL(path, local) : new URL(`${scheme}://${host}${path}`);
  const headers = { "User-Agent": "Mozilla/5.0 (compatible; MamboSEOCheck/1.0; +https://mambocarhire.com/)", Accept: "text/html,application/xml,*/*" };
  if (local) {
    headers.Host = host;
    if (scheme === "https") headers["X-Forwarded-Proto"] = "https";
  }
  const lib = target.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(target, { method, headers }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.setTimeout(20000, () => req.destroy(new Error(`timeout: ${target}`)));
    req.end();
  });
}

const decode = (value) => value?.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const attr = (tag, name) => decode(tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1]);
const tags = (html, re) => [...html.matchAll(re)].map((m) => m[0]);
const metaContent = (html, key, value) => tags(html, /<meta\b[^>]*>/gi).filter((t) => attr(t, key)?.toLowerCase() === value).map((t) => attr(t, "content"));
const noindexHeader = (res) => /noindex/i.test(String(res.headers["x-robots-tag"] || ""));

/* -------------------------------------------------------------- robots.txt */
const robots = await get("/robots.txt");
if (robots.status !== 200) fail("/robots.txt", `status ${robots.status}`);
if (!/^text\/plain/.test(robots.headers["content-type"] || "")) fail("/robots.txt", `content-type ${robots.headers["content-type"]}`);
if (!robots.body.includes(`Sitemap: ${ORIGIN}/sitemap.xml`)) fail("/robots.txt", "no Sitemap line for the canonical sitemap");
const disallowed = robots.body.split(/\r?\n/).filter((l) => /^disallow:/i.test(l)).map((l) => l.split(":")[1].trim()).filter(Boolean);
if (/^disallow:\s*\/\s*$/im.test(robots.body)) fail("/robots.txt", "blocks the whole site");

/* ------------------------------------------------------------- sitemap.xml */
const sitemap = await get("/sitemap.xml");
if (sitemap.status !== 200) fail("/sitemap.xml", `status ${sitemap.status}`);
if (!/xml/.test(sitemap.headers["content-type"] || "")) fail("/sitemap.xml", `content-type ${sitemap.headers["content-type"]} (must be XML, not the app's HTML)`);
if (!sitemap.body.startsWith("<?xml") || !/<urlset\b[^>]*xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/.test(sitemap.body)) fail("/sitemap.xml", "not a sitemaps.org urlset");
const pageLocs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1]));
const imageLocs = [...sitemap.body.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => decode(m[1]));
if (new Set(pageLocs).size !== pageLocs.length) fail("/sitemap.xml", "duplicate URLs");
for (const loc of [...sitemap.body.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1])) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(loc) || loc > new Date().toISOString().slice(0, 10)) fail("/sitemap.xml", `bad lastmod ${loc}`);
}
for (const loc of pageLocs) {
  const url = new URL(loc);
  if (url.origin !== ORIGIN || url.search || url.hash || (url.pathname !== "/" && url.pathname.endsWith("/"))) fail("/sitemap.xml", `non-canonical URL ${loc}`);
  if (disallowed.some((path) => url.pathname.startsWith(path))) fail("/sitemap.xml", `${loc} is blocked by robots.txt`);
}

/* ----------------------------------------------------------- public pages */
const titles = new Map();
const descriptions = new Map();
const links = new Map(); // internal href -> first page that links to it
for (const loc of pageLocs) {
  const path = new URL(loc).pathname;
  const res = await get(path);
  if (res.status !== 200) { fail(path, `status ${res.status}${res.headers.location ? ` -> ${res.headers.location}` : ""}`); continue; }
  if (!/^text\/html/.test(res.headers["content-type"] || "")) fail(path, `content-type ${res.headers["content-type"]}`);
  if (noindexHeader(res)) fail(path, `X-Robots-Tag: ${res.headers["x-robots-tag"]}`);
  const html = res.body;
  const head = html.split("</head>")[0];
  const titleTags = tags(head, /<title\b[^>]*>[\s\S]*?<\/title>/gi);
  if (titleTags.length !== 1) fail(path, `${titleTags.length} <title> tags`);
  const title = decode(titleTags[0]?.replace(/<[^>]+>/g, "").trim());
  if (!title) fail(path, "empty title");
  else if (title.length > 70) notes.push(`${path}: title is ${title.length} characters (may be shortened in results)`);
  const description = metaContent(head, "name", "description");
  if (description.length !== 1 || !description[0]) fail(path, `${description.length} meta descriptions`);
  const canonical = tags(head, /<link\b[^>]*rel="canonical"[^>]*>/gi).map((t) => attr(t, "href"));
  if (canonical.length !== 1) fail(path, `${canonical.length} canonical links`);
  else if (canonical[0] !== loc) fail(path, `canonical ${canonical[0]} is not the sitemap URL ${loc}`);
  const robotsMeta = metaContent(head, "name", "robots");
  if (robotsMeta.some((v) => /noindex|none/i.test(v))) fail(path, `robots meta "${robotsMeta}"`);
  const ogUrl = metaContent(head, "property", "og:url");
  if (ogUrl[0] !== loc) fail(path, `og:url ${ogUrl[0]} is not ${loc}`);
  for (const key of ["og:title", "og:description", "og:image"]) if (!metaContent(head, "property", key)[0]) fail(path, `missing ${key}`);
  for (const key of ["twitter:card", "twitter:title"]) if (!metaContent(head, "name", key)[0]) fail(path, `missing ${key}`);
  const h1s = tags(html, /<h1\b[^>]*>[\s\S]*?<\/h1>/gi);
  if (h1s.length !== 1) fail(path, `${h1s.length} <h1> elements`);
  const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
  if (!ld.length) fail(path, "no JSON-LD");
  for (const [, json] of ld) {
    try {
      const graph = JSON.parse(json)["@graph"] || [];
      if (!graph.some((node) => node["@type"] === "WebPage" && node.url === loc)) fail(path, "JSON-LD has no WebPage node for this URL");
      if (/aggregateRating|"review"/.test(json)) fail(path, "JSON-LD contains ratings or reviews");
      for (const crumb of graph.find((n) => n["@type"] === "BreadcrumbList")?.itemListElement || []) {
        if (!pageLocs.includes(crumb.item)) fail(path, `breadcrumb points to ${crumb.item}, not a sitemap URL`);
      }
    } catch (error) { fail(path, `invalid JSON-LD: ${error.message}`); }
  }
  for (const img of tags(html, /<img\b[^>]*>/gi)) if (!/\salt="/i.test(img)) fail(path, `image without alt: ${attr(img, "src")}`);
  if (!/<div id="root"><!--\$--><div/.test(html) && !/<div id="root">\s*<[a-z]/.test(html)) fail(path, "#root is empty: the page needs JavaScript to show content");
  if (title) titles.set(title, [...(titles.get(title) || []), path]);
  if (description[0]) descriptions.set(description[0], [...(descriptions.get(description[0]) || []), path]);
  for (const a of tags(html, /<a\b[^>]*>/gi)) {
    const href = attr(a, "href");
    if (!href || /^(#|tel:|mailto:|https:\/\/wa\.me\/|javascript:)/.test(href)) continue;
    const url = new URL(href, loc);
    if (url.hostname.replace(/^www\./, "") !== CANONICAL_HOST) continue;
    if (url.origin !== ORIGIN) fail(path, `internal link to non-canonical origin ${href}`);
    const key = url.pathname + url.search;
    if (!links.has(key)) links.set(key, path);
  }
}
for (const [title, pages] of titles) if (pages.length > 1) fail("titles", `"${title}" used by ${pages.join(", ")}`);
for (const [text, pages] of descriptions) if (pages.length > 1) fail("descriptions", `"${text.slice(0, 50)}…" used by ${pages.join(", ")}`);

/* ------------------------------------------------- redirects to canonical */
// Sample: the homepage, one page, one vehicle page (or every page with --all-redirects).
const samplePaths = args.includes("--all-redirects") ? pageLocs.map((l) => new URL(l).pathname)
  : [...new Set(["/", new URL(pageLocs[1] || ORIGIN).pathname, new URL(pageLocs.find((l) => l.includes("/fleet/")) || ORIGIN).pathname])];
for (const path of samplePaths) {
  const loc = `${ORIGIN}${path}`;
  const variants = [
    { label: "http://", scheme: "http", host: CANONICAL_HOST, path },
    { label: "https://www.", scheme: "https", host: `www.${CANONICAL_HOST}`, path },
    { label: "http://www.", scheme: "http", host: `www.${CANONICAL_HOST}`, path },
    ...(path === "/" ? [{ label: "/index.html", scheme: "https", host: CANONICAL_HOST, path: "/index.html" }] : [{ label: "trailing slash", scheme: "https", host: CANONICAL_HOST, path: `${path}/` }]),
  ];
  for (const variant of variants) {
    const res = await get(variant.path, variant);
    const where = `${variant.label} ${variant.path}`;
    if (res.status !== 301) { fail(where, `expected 301, got ${res.status}`); continue; }
    if (res.headers.location !== loc) { fail(where, `redirects to ${res.headers.location}, expected ${loc} in one hop`); continue; }
    const final = await get(path);
    if (final.status !== 200) fail(where, `redirect target answers ${final.status}`);
  }
}

/* ------------------------------------------------------ internal links */
if (!quick) {
  for (const [href, from] of links) {
    const url = new URL(href, ORIGIN);
    const pathOnly = url.pathname;
    const isPrivate = PRIVATE_ROUTES.some((p) => pathOnly === p || pathOnly.startsWith(`${p}/`)) || /^\/(admin|booking|payment|invoice)(\/|$)/.test(pathOnly);
    if (!url.search && !isPrivate && pageLocs.includes(`${ORIGIN}${pathOnly}`)) continue; // already checked as a sitemap page
    const res = await get(href);
    if (res.status !== 200) { fail(`link ${href} (from ${from})`, `status ${res.status}`); continue; }
    if (isPrivate) continue; // checked below
    if (url.search) {
      const canonical = tags(res.body.split("</head>")[0], /<link\b[^>]*rel="canonical"[^>]*>/gi).map((t) => attr(t, "href"))[0];
      if (canonical !== `${ORIGIN}${pathOnly}`) fail(`link ${href}`, `canonical ${canonical}, expected ${ORIGIN}${pathOnly}`);
    } else if (!/\.(webp|jpe?g|png|svg|pdf|xml|txt)$/.test(pathOnly)) {
      fail(`link ${href} (from ${from})`, "internal page that is not in the sitemap");
    }
  }
}
for (const image of imageLocs) {
  const res = await get(new URL(image).pathname, { method: "HEAD" });
  if (res.status !== 200 || !/^image\//.test(res.headers["content-type"] || "")) fail(`sitemap image ${image}`, `status ${res.status} ${res.headers["content-type"]}`);
}

/* ---------------------------------------------- private and unknown URLs */
for (const path of PRIVATE_ROUTES) {
  const res = await get(path);
  const meta = metaContent(res.body.split("</head>")[0], "name", "robots");
  if (res.status !== 200) fail(path, `status ${res.status}`);
  if (!noindexHeader(res)) notes.push(`${path}: no X-Robots-Tag noindex header (meta robots: ${meta.join(", ") || "none"})`);
  if (!meta.some((v) => /noindex/i.test(v)) && !noindexHeader(res)) fail(path, "private route is indexable");
  if (pageLocs.includes(`${ORIGIN}${path}`)) fail(path, "private route is in the sitemap");
}
for (const path of ["/this-page-does-not-exist", "/fleet/no-such-car", "/api/v1/bookings/"]) {
  const res = await get(path);
  if (res.status !== 404) fail(path, `unknown URL answers ${res.status}, expected 404`);
}

/* ------------------------------------------------------------- report */
console.log(`Checked ${local ? `${local} as ${ORIGIN}` : ORIGIN}: ${pageLocs.length} sitemap pages, ${imageLocs.length} sitemap images, ${links.size} internal links, ${samplePaths.length} redirect samples, ${PRIVATE_ROUTES.length} private routes.`);
for (const note of notes) console.log(`note  ${note}`);
for (const failure of failures) console.log(`FAIL  ${failure}`);
if (failures.length) {
  console.log(`${failures.length} problem(s).`);
  process.exit(1);
}
console.log("All HTTP SEO checks passed.");
