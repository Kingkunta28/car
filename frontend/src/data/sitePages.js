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
  { path: "/transfer" },
  { path: "/before-you-rent" },
  { path: "/about" },
  { path: "/contact" },
  { path: "/privacy", lastmod: LEGAL_UPDATED },
  { path: "/terms", lastmod: LEGAL_UPDATED },
];

/** Robots.txt paths: private areas that are already noindex. */
export const ROBOTS_DISALLOW = ["/admin", "/booking/", "/payment/", "/invoice"];
