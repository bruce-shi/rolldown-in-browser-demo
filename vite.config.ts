import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";


import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig({
  plugins: [
    cloudflare({
      viteEnvironment: { name: "ssr" },
    }),
    nodePolyfills({
      include: ["path", "process", "util"],
      globals: {
        process: true,
      },
      protocolImports: true,
    }),
    tailwindcss(),
    reactRouter(),
    tsconfigPaths(),
    // COOP/COEP headers required for SharedArrayBuffer (used by @rolldown/browser WASM)
    {
      name: "configure-response-headers",
      enforce: "pre" as const,
      configureServer: (server) => {
        server.middlewares.use((_req, res, next) => {
          res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
          res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
          next();
        });
      },
    },
  ],
  optimizeDeps: {
    // Don't pre-bundle @rolldown/browser — it's a WASM ESM module and needs to stay as-is
    exclude: ["@rolldown/browser"],
    // Include memfs so esbuild handles path-browserify aliasing at dep-optimization time
    include: ["memfs"],
    esbuildOptions: {
      target: "esnext",
    },
  },
  build: {
    target: "esnext",
  },
});

