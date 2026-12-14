// Build-time static HTML for every public page.
//
// Each public URL gets its own HTML file with:
//   - the page's own <title>, description, canonical, Open Graph and JSON-LD
//     (the same values React's <Seo> renders; see src/data/seoContent.js);
//   - the real page itself inside #root: the React app rendered at build time
//     by src/entry-server.jsx, with the same markup and Tailwind classes the
//     browser renders. The stylesheet in <head> styles it on the first paint,
//     and main.jsx hydrates it in place, so visitors never see unstyled or
//     placeholder content while the JavaScript bundle loads.
//
// Output (all inside dist/):
//   index.html                     homepage
//   prerendered/<path>.html         other public pages, served at /<path>
//   app.html                        noindex shell for private routes (admin, booking, payment)
//   404.html                        noindex shell served with HTTP 404 for unknown URLs
import fs from "node:fs";
import path from "node:path";
import { PUBLIC_PAGES, resolveSiteUrl } from "../src/data/sitePages.js";
import { DEFAULT_BOOKING_OPTIONS, DEFAULT_VEHICLES } from "../src/data/vehicles.js";
import { BRAND, DEFAULT_OG_IMAGE, metaForPath, pageGraph, faqNode, findLandingPage, vehicleNode } from "../src/data/seoContent.js";
import { faqs } from "../src/lib/content.js";

const en = JSON.parse(fs.readFileSync(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));

/* ------------------------------------------------------------- helpers */

const lookup = (key) => key.split(".").reduce((node, part) => node?.[part], en);
/** Minimal i18next-compatible t() over the English strings (interpolation, plurals, defaultValue). */
export function t(key, vars = {}) {
  let value = vars.count != null ? lookup(`${key}_${vars.count === 1 ? "one" : "other"}`) : undefined;
  if (typeof value !== "string") value = lookup(key);
  if (typeof value !== "string") value = vars.defaultValue ?? key;
  return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name) => (vars[name] ?? ""));
}

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const json = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
const LD_JSON = /<script[^>]*type="application\/ld\+json"/;

/* ------------------------------------------------------------ document */

function headTags({ siteUrl, pagePath, meta, image, schema, preload, body }) {
  const url = `${siteUrl}${pagePath}`;
  const ogImage = /^https?:/.test(image || "") ? image : `${siteUrl}${image || DEFAULT_OG_IMAGE}`;
  const graph = pageGraph({ siteUrl, path: pagePath, title: meta.title, description: meta.description, name: meta.name, image, extra: schema });
  return [
    `<title data-prerender>${esc(meta.title)}</title>`,
    `<meta data-prerender name="description" content="${esc(meta.description)}" />`,
    `<link data-prerender rel="canonical" href="${esc(url)}" />`,
    `<meta data-prerender name="robots" content="index, follow, max-image-preview:large" />`,
    `<meta data-prerender property="og:type" content="website" />`,
    `<meta data-prerender property="og:site_name" content="${BRAND}" />`,
    `<meta data-prerender property="og:locale" content="en_US" />`,
    `<meta data-prerender property="og:title" content="${esc(meta.title)}" />`,
    `<meta data-prerender property="og:description" content="${esc(meta.description)}" />`,
    `<meta data-prerender property="og:url" content="${esc(url)}" />`,
    `<meta data-prerender property="og:image" content="${esc(ogImage)}" />`,
    `<meta data-prerender name="twitter:card" content="summary_large_image" />`,
    `<meta data-prerender name="twitter:title" content="${esc(meta.title)}" />`,
    `<meta data-prerender name="twitter:description" content="${esc(meta.description)}" />`,
    `<meta data-prerender name="twitter:image" content="${esc(ogImage)}" />`,
    ...(preload ? [`<link data-prerender rel="preload" as="image" href="${esc(preload)}" fetchpriority="high" />`] : []),
    // The rendered page already carries <Seo>'s JSON-LD inline (React does not
    // hoist it); the head copy is only for a body that lacks one.
    ...(LD_JSON.test(body) ? [] : [`<script data-prerender type="application/ld+json">${json(graph)}</script>`]),
  ].join("\n    ");
}

const SEO_BLOCK = /<!--\s*seo:start[\s\S]*?seo:end\s*-->/;
const BODY_SLOT = "<!-- prerender:body -->";

function fill(template, head, body) {
  if (!SEO_BLOCK.test(template) || !template.includes(BODY_SLOT)) {
    throw new Error("index.html is missing the <!-- seo:start --> ... <!-- seo:end --> block or the <!-- prerender:body --> slot");
  }
  return template.replace(SEO_BLOCK, () => head).replace(BODY_SLOT, () => body);
}

const shellHead = (title) => [
  `<title data-prerender>${esc(title)}</title>`,
  `<meta data-prerender name="robots" content="noindex, nofollow" />`,
].join("\n    ");

/**
 * Every file to write, as { path, file, html } with paths relative to dist/.
 * `renderApp(url)` returns the app's HTML for a URL (scripts/ssr-render.mjs).
 */
export async function prerenderPages({ template, siteUrl, heroPoster, renderApp }) {
  const base = resolveSiteUrl(siteUrl);
  const options = DEFAULT_BOOKING_OPTIONS;
  const pages = [];
  const page = async (pagePath, file, { image, schema = [], preload } = {}) => {
    const meta = metaForPath(pagePath);
    if (!meta) throw new Error(`No SEO metadata for ${pagePath}`);
    const body = await renderApp(pagePath);
    const head = headTags({ siteUrl: base, pagePath, meta, image, schema, preload, body });
    pages.push({ path: pagePath, file, html: fill(template, head, body) });
  };

  for (const { path: pagePath } of PUBLIC_PAGES) {
    if (pagePath === "/") {
      await page("/", "index.html", { schema: [faqNode(faqs(options, t))], preload: heroPoster });
    } else if (findLandingPage(pagePath)) {
      await page(pagePath, `prerendered${pagePath}.html`, { schema: [faqNode(findLandingPage(pagePath, options).faqs)] });
    } else {
      await page(pagePath, `prerendered${pagePath}.html`);
    }
  }
  for (const vehicle of DEFAULT_VEHICLES) {
    await page(`/fleet/${vehicle.slug}`, `prerendered/fleet/${vehicle.slug}.html`,
      { image: vehicle.images?.[0]?.url, schema: [vehicleNode(base, vehicle)] });
  }
  pages.push({ path: null, file: "app.html", html: fill(template, shellHead(BRAND), "") });
  // Any unknown URL renders the same "not found" page, so it is prerendered too.
  pages.push({ path: null, file: "404.html", html: fill(template, shellHead(`${t("info.notFound.title")} | ${BRAND}`), await renderApp("/404")) });
  return pages;
}

/** Writes the pages into a built dist/ directory (called by the Vite plugin after the bundle is written). */
export async function writePrerenderedPages(outDir, { siteUrl, heroPoster, renderApp }) {
  const template = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
  const pages = await prerenderPages({ template, siteUrl, heroPoster, renderApp });
  for (const { file, html } of pages) {
    const target = path.join(outDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, html, "utf8");
  }
  return pages;
}
