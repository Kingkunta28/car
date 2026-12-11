import { useLocation } from "react-router-dom";
import { resolveSiteUrl } from "../data/sitePages";
import { BRAND, DEFAULT_OG_IMAGE, businessNode, metaForPath, pageGraph } from "../data/seoContent";

/** Public pages: indexable, with large image previews allowed in search results. */
export const INDEX_ROBOTS = "index, follow, max-image-preview:large";

// React 19 hoists <title>, <meta> and <link> rendered anywhere into <head>.
// The prerendered copies of these tags (scripts/prerender.mjs) are removed in
// main.jsx before the first render, so each page ends up with exactly one set.
// Canonical origin; the sitemap and prerendered pages use the same value.
const SITE_URL = resolveSiteUrl(import.meta.env.VITE_SITE_URL);

const absolute = (value) => (/^https?:\/\//.test(value) ? value : `${SITE_URL}${value}`);
export const formatTitle = (title) => (!title ? BRAND : title.includes(BRAND) ? title : `${title} | ${BRAND}`);

/** JSON for a <script> element: "<" is escaped so text can never close the tag. */
export const jsonLdText = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

/**
 * Page metadata. Indexable pages pass `path` (their canonical path); title and
 * description default to the shared copy in data/seoContent.js. Pages without
 * a path, or with `noindex`, get `noindex, nofollow` and no canonical link.
 *
 * Visitors can view a translation with ?lang=xx. Those views keep the English
 * URL's content structure but different text, so they are marked noindex: only
 * the English pages are canonical and listed in the sitemap.
 */
export function Seo({ title, description, path, image, noindex = false, schema = [] }) {
  const { search } = useLocation();
  const meta = path != null ? metaForPath(path) : null;
  const fullTitle = formatTitle(title ?? meta?.title);
  const text = description ?? meta?.description;
  const language = new URLSearchParams(search).get("lang");
  const indexable = !noindex && path != null && (!language || language === "en");
  const url = path != null ? `${SITE_URL}${path}` : null;
  const ogImage = absolute(image || DEFAULT_OG_IMAGE);
  const graph = indexable
    ? pageGraph({ siteUrl: SITE_URL, path, title: fullTitle, description: text, name: meta?.name, image, extra: schema })
    : null;
  return (
    <>
      <title>{fullTitle}</title>
      {text && <meta name="description" content={text} />}
      {indexable
        ? <><link rel="canonical" href={url} /><meta name="robots" content={INDEX_ROBOTS} /></>
        : <meta name="robots" content={language && !noindex && path != null ? "noindex, follow" : "noindex, nofollow"} />}
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={BRAND} />
      <meta property="og:locale" content="en_US" />
      <meta property="og:title" content={fullTitle} />
      {text && <meta property="og:description" content={text} />}
      {url && <meta property="og:url" content={url} />}
      <meta property="og:image" content={ogImage} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      {text && <meta name="twitter:description" content={text} />}
      <meta name="twitter:image" content={ogImage} />
      {graph && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(graph) }} />}
    </>
  );
}

/** Kept for callers outside the page graph. */
export const businessJsonLd = () => ({ "@context": "https://schema.org", ...businessNode(SITE_URL) });

export { SITE_URL };
