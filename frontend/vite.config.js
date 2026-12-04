import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { seoFilesPlugin } from "./scripts/seo-files.mjs";

// In development the PHP API is proxied so the browser sees one origin
// (session cookies + CSRF work exactly as in production behind a rewrite).
export default defineConfig({
  plugins: [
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
