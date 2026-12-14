// Build-time renderer: produces the real app's HTML for one URL, so each
// prerendered page (scripts/prerender.mjs) shows the finished design before any
// JavaScript runs. Bundled for Node by scripts/ssr-render.mjs; never shipped to
// the browser.
import { prerenderToNodeStream } from "react-dom/static";
import { StaticRouter } from "react-router-dom";
import { i18nReady } from "./i18n";
import App, { createQueryClient, preloadRoute } from "./App";

const streamToString = async (stream) => {
  let html = "";
  for await (const chunk of stream) html += chunk;
  return html;
};

/**
 * React 19 hoists <title>, <meta> and <link> elements to <head>; for a partial
 * tree it writes them before the body markup. prerender.mjs writes the page's
 * head tags itself, so these leading tags are dropped here.
 */
const HOISTED = /^(?:\s*<(?:title|meta|link)\b[^>]*>(?:[^<]*<\/title>)?)+/;

/** Fully rendered HTML for the page at `url` (every code-split route is waited for). */
export async function render(url) {
  // Same order as the browser entry: language, then the page's code, so both
  // render the identical tree and hydration adopts the markup unchanged.
  await i18nReady;
  await preloadRoute(new URL(url, "https://prerender.local").pathname);
  // A component that throws would otherwise ship its loading fallback, which
  // is exactly the unstyled first paint this step exists to prevent: fail the build.
  const errors = [];
  const { prelude } = await prerenderToNodeStream(
    <App queryClient={createQueryClient()} Router={StaticRouter} routerProps={{ location: url }} />,
    { onError: (error) => { errors.push(error); } },
  );
  const html = await streamToString(prelude);
  if (errors.length) throw new Error(`Prerendering ${url} failed: ${errors[0]?.stack || errors[0]}`);
  return html.replace(HOISTED, "");
}
