import { startTransition } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import i18n, { i18nReady } from "./i18n";
import App, { createQueryClient, preloadRoute } from "./App";

// Public pages ship prerendered <head> tags (scripts/prerender.mjs) so crawlers
// see the right title, canonical and JSON-LD before JavaScript runs. React's
// <Seo> renders its own copies, so the static ones are removed first: each page
// keeps exactly one title, description and canonical link.
document.querySelectorAll("head [data-prerender]").forEach((node) => node.remove());

const container = document.getElementById("root");
const app = <App queryClient={createQueryClient()} Router={BrowserRouter} />;

// Public pages arrive with the real, fully styled page already in #root (the
// app rendered at build time by src/entry-server.jsx), so the first paint is
// the finished design. React takes that markup over in place (hydration)
// instead of replacing it. The markup is English: a visitor who chose another
// language gets a fresh render, which swaps the styled English text for the
// styled translation. Private routes (app.html) have an empty #root.
// The fresh render runs as a transition: if a code-split page is still
// resolving, React keeps the current (prerendered, styled) DOM on screen
// instead of committing the loading spinner over it.
const start = () => {
  const prerendered = container.firstElementChild !== null;
  if (prerendered && (i18n.resolvedLanguage || i18n.language) === "en") hydrateRoot(container, app);
  else startTransition(() => createRoot(container).render(app));
};

// Waits for the visitor's language file (English is bundled; others load on
// demand) and the current page's code chunk.
Promise.all([i18nReady.catch(() => {}), preloadRoute(window.location.pathname)]).then(start, start);
