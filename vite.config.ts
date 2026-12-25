import { fileURLToPath, URL } from "node:url";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// The service runs on this port during development; Vite proxies /api to it
const servicePort = Number(process.env.IMAGELADEN_PORT ?? 47800);

/** The demo (`--mode demo`) starts from src/demo/main.ts, which puts the demo's API in place first */
const demoEntry = (): Plugin => ({
  name: "imageladen-demo-entry",
  // "pre": before Vite reads the entry script out of the page
  transformIndexHtml: { order: "pre", handler: (html) => html.replace("/src/main.tsx", "/src/demo/main.ts") },
});

/** The demo loads the interface from its entry; named in the page, both arrive together and not one after the other */
const preloadInterface = (): Plugin => ({
  name: "imageladen-demo-preload",
  transformIndexHtml: {
    order: "post",
    handler: (_html, { bundle = {} }) =>
      Object.values(bundle)
        .filter((file) => file.type === "chunk" && file.facadeModuleId?.endsWith("/src/main.tsx"))
        .map((file) => ({
          tag: "link",
          attrs: { rel: "modulepreload", crossorigin: true, href: `./${file.fileName}` },
          injectTo: "head" as const,
        })),
  },
});

export default defineConfig(({ mode }) => ({
  // The demo lives in a folder of GitHub Pages, so its files are addressed relative to the page
  base: mode === "demo" ? "./" : "/",
  plugins: [
    ...(mode === "demo" ? [demoEntry(), preloadInterface()] : []),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      emitTsDeclarations: true,
      // The language chosen in the settings comes in through src/lib/appearance.ts
      strategy: ["preferredLanguage", "baseLocale"],
    }),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    proxy: {
      // The service accepts only its own Host and Origin, so the proxy presents the request as its own
      "/api": {
        target: `http://127.0.0.1:${servicePort}`,
        changeOrigin: true,
        configure: (proxy) => proxy.on("proxyReq", (request) => request.removeHeader("origin")),
      },
    },
  },
  build: { outDir: mode === "demo" ? "dist-demo" : "dist" },
}));
