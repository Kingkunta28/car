// Single source of truth for the public site's canonical domain and its
// indexable pages. Used by the <Seo> canonical tags and by the build-time
// sitemap generator (vite.config.js), so the two can never disagree.
// Plain JavaScript with no imports, so Node can load it at build time.

/** Primary production domain: HTTPS, no www, no trailing slash. */
export const PRODUCTION_SITE_URL = "https://mambocarhire.com";

/** Normalise a configured site URL; falls back to the production domain. */
export function resolveSiteUrl(value) {
  return String(value || PRODUCTION_SITE_URL).trim().replace(/\/+$/, "");
}

/** "Last updated" date shown on the Privacy Policy and Terms pages. */
export const LEGAL_UPDATED = "2026-11-01";

/** When the search landing pages' copy (src/data/seoContent.js) was last changed. Update it with the copy. */
export const LANDING_UPDATED = "2026-12-11";

/**
 * When the About, Transfer and Before-you-rent pages and the vehicle pages'
 * guides (src/data/seoContent.js) were last rewritten. Update it with the copy.
 */
export const CONTENT_UPDATED = "2026-12-17";

/**
 * Public, indexable pages (each renders <Seo path=...> without noindex).
 * Paths match the router in main.jsx and the canonical tags exactly: no
 * trailing slash except the homepage. `lastmod` is set only where the page
 * itself states when it last changed.
 *
 * Deliberately excluded (noindex, private or utility pages): /admin/*,
 * /booking/confirmation/*, /booking/manage, /invoice, /payment/return.
 */
export const PUBLIC_PAGES = [
  { path: "/" },
  { path: "/fleet" },
  { path: "/book" },
  { path: "/transfer", lastmod: CONTENT_UPDATED },
  { path: "/before-you-rent", lastmod: CONTENT_UPDATED },
  { path: "/about", lastmod: CONTENT_UPDATED },
  { path: "/contact" },
  { path: "/privacy", lastmod: LEGAL_UPDATED },
  { path: "/terms", lastmod: LEGAL_UPDATED },
  // Search landing pages (copy in src/data/seoContent.js, route in main.jsx).
  { path: "/cheap-car-rental-zanzibar", lastmod: LANDING_UPDATED },
  { path: "/self-drive-car-rental-zanzibar", lastmod: LANDING_UPDATED },
  { path: "/airport-car-rental-zanzibar", lastmod: LANDING_UPDATED },
];

/**
 * Routes that render the private, noindex app shell (dist/app.html) on the
 * server: everything else is either a prerendered public page or a 404.
 * Keep in step with main.jsx, public/.htaccess and vercel.json.
 */
export const APP_SHELL_PREFIXES = ["/admin", "/booking", "/payment", "/invoice"];

/**
 * Robots.txt paths. Only the staff dashboard, which no public page links to,
 * is blocked from crawling. The guest routes (/booking/*, /payment/*,
 * /invoice) stay crawlable on purpose: "My booking" is linked from every
 * page, and a blocked URL that is linked everywhere can be indexed without
 * its content. Crawlable, they are kept out of the index by their noindex
 * meta tag and X-Robots-Tag header (public/.htaccess), which Google can only
 * see on pages it is allowed to fetch.
 */
export const ROBOTS_DISALLOW = ["/admin"];
