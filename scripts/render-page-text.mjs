// Renders the text of the public pages to a JSON file, for the build (scripts/lpSeo.ts, MIP-3430).
//
//     node scripts/render-page-text.mjs <out.json>
//
// The pages are React components written for a browser, so this runs in its own process with a
// jsdom window, and loads them through Vite (the same transforms, env values and imports as the
// app). Nothing here goes into the bundle. The one thing it asks a server for is the public plan
// prices, for one line of /plans; without them the line is left out.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fetchPlanPrices } from "./plan-prices.mjs";

// Before React is loaded: it reads this when it is first imported.
process.env.NODE_ENV = "production";

const { JSDOM } = await import("jsdom");
const { createServer, loadEnv } = await import("vite");

const out = process.argv[2];
if (!out) throw new Error("render-page-text: no output file given");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { prices, why } = await fetchPlanPrices(
    loadEnv("production", root, "VITE_").VITE_API_BASE_URL
);

const { window } = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://genosai.dev/",
    pretendToBeVisual: true,
});
window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
});
const define = (name, value) =>
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
define("window", window);
for (const name of Object.getOwnPropertyNames(window)) {
    if (!(name in globalThis)) define(name, window[name]);
}
// Node has its own of these, which are not the page's.
for (const name of ["navigator", "localStorage", "sessionStorage"]) define(name, window[name]);

const server = await createServer({
    configFile: false,
    root,
    mode: "production",
    logLevel: "error",
    // The React plugin would compile JSX for development, which production React cannot run.
    oxc: { jsx: { runtime: "automatic", development: false } },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
});
try {
    const { renderAll } = await server.ssrLoadModule("/src/lp/seo/prerender.tsx");
    writeFileSync(out, JSON.stringify(await renderAll(prices)));
    const { priceLine } = await server.ssrLoadModule("/src/lp/seo/priceLine.ts");
    console.log(
        priceLine(prices, "en")
            ? "render-page-text: /plans price line written"
            : `render-page-text: /plans price line left out (${why || "no complete monthly prices"})`
    );
} finally {
    await server.close();
}
// Modules of the app leave timers behind; the work is done.
process.exit(0);
