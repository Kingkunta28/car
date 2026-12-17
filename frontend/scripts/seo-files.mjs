// Builds sitemap.xml and robots.txt for the public site.
// Called by the Vite plugin in vite.config.js (build output and dev server)
// and by scripts/check-seo-files.mjs.
import { CONTENT_UPDATED, PUBLIC_PAGES, ROBOTS_DISALLOW, resolveSiteUrl } from "../src/data/sitePages.js";
import { DEFAULT_VEHICLES } from "../src/data/vehicles.js";
import { writePrerenderedPages } from "./prerender.mjs";
import { createAppRenderer, isSsrBuild } from "./ssr-render.mjs";

const SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9";
const IMAGE_NS = "http://www.google.com/schemas/sitemap-image/1.1";
const MAX_URLS = 50_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const escapeXml = (value) => String(value).replace(/[<>&'"]/g, (char) => ({
  "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;",
}[char]));

/**
 * Canonical URL entries: the static public pages plus one page per vehicle in
 * the catalogue that the vehicle detail route (/fleet/:slug) renders. Vehicle
 * pages also list their photos (Google image sitemap extension), so the car
 * photos can be found in image search with the page they belong to.
 */
export function sitemapEntries(siteUrl) {
  const base = resolveSiteUrl(siteUrl);
  const seen = new Set();
  const entries = [];
  const add = (path, lastmod, images = []) => {
    const loc = `${base}${path}`;
    if (seen.has(loc)) return;
    seen.add(loc);
    entries.push({ loc, ...(lastmod && ISO_DATE.test(lastmod) ? { lastmod } : {}), ...(images.length ? { images } : {}) });
  };
  for (const page of PUBLIC_PAGES) add(page.path, page.lastmod);
  for (const vehicle of DEFAULT_VEHICLES) {
    // Only slugs that are valid URL segments get a page (the router matches them verbatim).
    if (typeof vehicle.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(vehicle.slug)) {
      const images = (vehicle.images || []).map((image) => (/^https?:\/\//.test(image.url) ? image.url : `${base}${image.url}`));
      add(`/fleet/${vehicle.slug}`, CONTENT_UPDATED, images);
    }
  }
  if (entries.length > MAX_URLS) throw new Error(`Sitemap has ${entries.length} URLs; split it into a sitemap index.`);
  return entries;
}

export function buildSitemap(siteUrl) {
  const urls = sitemapEntries(siteUrl).map(({ loc, lastmod, images = [] }) =>
    `  <url>\n    <loc>${escapeXml(loc)}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}`
    + images.map((image) => `\n    <image:image>\n      <image:loc>${escapeXml(image)}</image:loc>\n    </image:image>`).join("")
    + "\n  </url>");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NS}" xmlns:image="${IMAGE_NS}">\n${urls.join("\n")}\n</urlset>\n`;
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
  let resolved;
  return {
    name: "mambo-seo-files",
    configResolved(config) {
      resolved = config;
      siteUrl = resolveSiteUrl(getSiteUrl(config));
      if (config.command === "build" && !/^https:\/\/[a-z0-9.-]+$/i.test(siteUrl)) {
        config.logger.warn(`[seo] VITE_SITE_URL "${siteUrl}" is not an HTTPS origin; sitemap and canonical URLs will use it.`);
      }
    },
    // The self-hosted latin font files (src/index.css) are fetched with the HTML,
    // in parallel with the stylesheet, instead of after the CSS has been parsed
    // and laid out, so the first paint already uses the brand typefaces.
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (!ctx.bundle || isSsrBuild(resolved)) return html;
        return Object.values(ctx.bundle)
          .filter((file) => file.type === "asset" && /(^|\/)(montserrat|cormorant|cormorant-italic)-latin-[\w-]{8}\.woff2$/.test(file.fileName))
          .map((file) => ({ tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", href: `${resolved.base}${file.fileName}`, crossorigin: "" }, injectTo: "head" }));
      },
    },
    generateBundle() {
      if (isSsrBuild(resolved)) return;
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: buildSitemap(siteUrl) });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: buildRobots(siteUrl) });
    },
    async writeBundle(outputOptions, bundle) {
      // The build that bundles the prerenderer itself (scripts/ssr-render.mjs) uses this config too.
      if (isSsrBuild(resolved)) return;
      // The homepage's largest image (the hero poster) is preloaded so the browser
      // fetches it with the HTML instead of after the JavaScript runs.
      const poster = Object.values(bundle).find((file) => file.type === "asset" && /(^|\/)hero-poster-[\w-]+\.webp$/.test(file.fileName));
      const renderer = await createAppRenderer({ root: resolved.root, mode: resolved.mode, configFile: resolved.configFile });
      try {
        const pages = await writePrerenderedPages(outputOptions.dir, { siteUrl, heroPoster: poster ? `/${poster.fileName}` : null, renderApp: renderer.render });
        resolved.logger.info(`[seo] prerendered ${pages.length} HTML files with the real app markup`);
      } finally {
        renderer.close();
      }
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
