// Builds sitemap.xml and robots.txt for the public site.
// Called by the Vite plugin in vite.config.js (build output and dev server)
// and by scripts/check-seo-files.mjs.
import { PUBLIC_PAGES, ROBOTS_DISALLOW, resolveSiteUrl } from "../src/data/sitePages.js";
import { DEFAULT_VEHICLES } from "../src/data/vehicles.js";
import { writePrerenderedPages } from "./prerender.mjs";

const SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9";
const MAX_URLS = 50_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const escapeXml = (value) => String(value).replace(/[<>&'"]/g, (char) => ({
  "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;",
}[char]));

/**
 * Canonical URL entries: the static public pages plus one page per vehicle in
 * the catalogue that the vehicle detail route (/fleet/:slug) renders.
 */
export function sitemapEntries(siteUrl) {
  const base = resolveSiteUrl(siteUrl);
  const seen = new Set();
  const entries = [];
  const add = (path, lastmod) => {
    const loc = `${base}${path}`;
    if (seen.has(loc)) return;
    seen.add(loc);
    entries.push({ loc, ...(lastmod && ISO_DATE.test(lastmod) ? { lastmod } : {}) });
  };
  for (const page of PUBLIC_PAGES) add(page.path, page.lastmod);
  for (const vehicle of DEFAULT_VEHICLES) {
    // Only slugs that are valid URL segments get a page (the router matches them verbatim).
    if (typeof vehicle.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(vehicle.slug)) {
      add(`/fleet/${vehicle.slug}`);
    }
  }
  if (entries.length > MAX_URLS) throw new Error(`Sitemap has ${entries.length} URLs; split it into a sitemap index.`);
  return entries;
}

export function buildSitemap(siteUrl) {
  const urls = sitemapEntries(siteUrl).map(({ loc, lastmod }) =>
    `  <url>\n    <loc>${escapeXml(loc)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}\n  </url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NS}">\n${urls.join("\n")}\n</urlset>\n`;
}

export function buildRobots(siteUrl) {
  const base = resolveSiteUrl(siteUrl);
  return [
    "User-agent: *",
    "Allow: /",
    ...ROBOTS_DISALLOW.map((path) => `Disallow: ${path}`),
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

/**
 * Vite plugin: emits both files into the build and serves them in development.
 * After the bundle is written it also prerenders the public pages (scripts/prerender.mjs).
 */
export function seoFilesPlugin(getSiteUrl) {
  let siteUrl;
  return {
    name: "mambo-seo-files",
    configResolved(config) {
      siteUrl = resolveSiteUrl(getSiteUrl(config));
      if (config.command === "build" && !/^https:\/\/[a-z0-9.-]+$/i.test(siteUrl)) {
        config.logger.warn(`[seo] VITE_SITE_URL "${siteUrl}" is not an HTTPS origin; sitemap and canonical URLs will use it.`);
      }
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: buildSitemap(siteUrl) });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: buildRobots(siteUrl) });
    },
    writeBundle(outputOptions, bundle) {
      // The homepage's largest image (the hero poster) is preloaded so the browser
      // fetches it with the HTML instead of after the JavaScript runs.
      const poster = Object.values(bundle).find((file) => file.type === "asset" && /(^|\/)hero-poster-[\w-]+\.webp$/.test(file.fileName));
      const pages = writePrerenderedPages(outputOptions.dir, { siteUrl, heroPoster: poster ? `/${poster.fileName}` : null });
      this.info?.(`prerendered ${pages.length} HTML files`);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path === "/sitemap.xml") {
          res.setHeader("Content-Type", "application/xml; charset=utf-8");
          res.end(buildSitemap(siteUrl));
        } else if (path === "/robots.txt") {
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end(buildRobots(siteUrl));
        } else next();
      });
    },
  };
}
