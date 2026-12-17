import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { seoFilesPlugin } from "./scripts/seo-files.mjs";

// In development the PHP API is proxied so the browser sees one origin
// (session cookies + CSRF work exactly as in production behind a rewrite).
// The live site is static files, so a production build without the API host
// posts bookings to mambocarhire.com/api/... (404, nothing saved). Refuse it.
function requireApiBase() {
  return {
    name: "require-api-base",
    apply: "build",
    configResolved(config) {
      if (config.build.ssr || config.mode === "development") return;
      const base = loadEnv(config.mode, config.envDir || process.cwd(), "VITE_").VITE_API_BASE || "";
      if (!/^https?:\/\//.test(base)) {
        throw new Error(
          `VITE_API_BASE is "${base}" in mode "${config.mode}". ` +
            "Set it to https://api.mambocarhire.com (see frontend/.env.production)."
        );
      }
    },
  };
}

export default defineConfig({
  plugins: [
    requireApiBase(),
    react(),
    tailwindcss(),
    // sitemap.xml and robots.txt use the same VITE_SITE_URL as the canonical tags.
    seoFilesPlugin((config) => loadEnv(config.mode, config.envDir || process.cwd(), "VITE_").VITE_SITE_URL),
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8080",
    },
  },
  build: { sourcemap: false, chunkSizeWarningLimit: 700 },
});
