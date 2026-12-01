import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    // Service worker: keeps the app itself on the device so it opens without signal.
    // Data is cached separately (src/data/sync.ts); Supabase requests are never cached here.
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      manifest: false, // public/manifest.webmanifest is used as is
      workbox: {
        globPatterns: ["**/*.{js,css,html,png,ico,svg,webmanifest}"],
        navigateFallback: "/index.html",
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "@radix-ui/react-popover", "@radix-ui/react-select", "@dnd-kit/core", "@dnd-kit/sortable"],
  },
  optimizeDeps: {
    include: ["react", "react-dom", "react/jsx-runtime", "@tanstack/react-query"],
  },
});
