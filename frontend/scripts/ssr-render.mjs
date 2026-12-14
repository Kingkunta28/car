// Bundles src/entry-server.jsx for Node with the project's own Vite config
// (same plugins, env, aliases and asset file names as the browser build) and
// returns its render(url). Used after the client build (seo-files.mjs) and by
// the SEO checks.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** SSR-mode builds of the same config skip the prerender step, so it never recurses. */
export const isSsrBuild = (config) => Boolean(config.build?.ssr);

export async function createAppRenderer({ root, mode, configFile }) {
  const { build } = await import("vite");
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "mambo-ssr-"));
  await build({
    configFile,
    root,
    mode,
    logLevel: "warn",
    build: {
      ssr: path.join(root, "src/entry-server.jsx"),
      outDir,
      emptyOutDir: true,
      copyPublicDir: false,
      minify: false,
      sourcemap: false,
      rollupOptions: { output: { entryFileNames: "entry-server.mjs", inlineDynamicImports: true } },
    },
    // Bundle every dependency so Node never loads browser-only package entry
    // points (e.g. gsap's ESM files inside a CommonJS package) on its own.
    ssr: { noExternal: true },
  });
  const { render } = await import(pathToFileURL(path.join(outDir, "entry-server.mjs")).href);
  return { render, close: () => fs.rmSync(outDir, { recursive: true, force: true }) };
}
