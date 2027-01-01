// Generates dist/serve.json — security headers INCLUDING a
// Content-Security-Policy whose allowed origins are derived from the
// same VITE_* env the bundle itself is built with, so the policy is
// correct in every environment (Railway, Cloud Run, local preview)
// without hardcoding hosts.
//
// Runs automatically after `npm run build` (postbuild) and explicitly
// in Dockerfile.cloudrun. The static `public/serve.json` (headers, no
// CSP) is Vite-copied into dist first and acts as the baseline for any
// build path that skips this script; this file OVERWRITES it with the
// full policy.
//
// The CSP only takes effect on `serve -s dist` deployments — the Vite
// dev server doesn't read serve.json, so local dev is never blocked.
//
// Directive rationale (from a full audit of what the app loads):
//   script-src  'self' + the two PostHog paths posthog-js loads scripts
//               from (below); the library itself is bundled.
//               'wasm-unsafe-eval' only in a build with huddles: WebAssembly of our
//               own may be compiled (the background blur, MIP-3897), text may not.
//               No 'unsafe-inline'/'unsafe-eval': no dependency evals. The inline
//               scripts of a built page, the boot guard of index.html and the
//               import map (`build.chunkImportMap`), are allowed by the hash of
//               their text; the rest of the app is src= module scripts.
//   style-src   'unsafe-inline' is required — MUI Joy/Emotion and
//               BlockNote inject runtime <style> without nonces.
//   img-src     an ALLOWLIST, not "any https origin" (MIP-734): an <img>
//               is a request that leaks whatever its URL carries, so a
//               note or chat message that embeds someone else's URL can
//               beacon to any host on load. Allowed: our own API and
//               media origins, GIPHY, GitHub avatars, and the one other
//               host real content embeds today (see EXTERNAL_IMAGE_HOSTS).
//               NOT for agent answers — those never render an <img> at
//               all (MIP-723, features/agentQA/agentMarkdown.tsx).
//               data:/blob: for pasted images and object-URL previews.
//   connect-src the API/Django/media/sockets/collab/PostHog origins,
//               with ws(s) variants for the socket hosts (socket.io
//               long-polls over http(s) before upgrading). Plus LiveKit,
//               which carries huddles, only in a build that has its address
//               (see livekitHosts). Sound and picture are WebRTC, which this
//               directive does not cover; played from a stream object, they
//               need nothing in media-src either.
//   worker-src  'self' blob: — Vite-bundled module workers (db/workers).
//   frame-src   ONE route of ours and nothing else (MIP-2228): `<django>/h/`, the
//               API's HTML-note page route. HTML notes show an
//               AI-written page in a sandboxed iframe whose `src` is that
//               short-lived URL; the API answers it with its own header
//               CSP (`sandbox allow-scripts`, no network), so the page's
//               inline scripts run WITHOUT any `unsafe-inline` here. (A
//               `srcdoc` frame would inherit this policy and every inline
//               script would be blocked.) A path-ended source matches that
//               prefix only: no other URL on the API host, and no other
//               host, can be framed (a build with a Turnstile site key also frames
//               challenges.cloudflare.com, MIP-2294). frame-ancestors 'none' mirrors
//               X-Frame-Options: DENY (it protects the app, not the frame).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const originOf = (raw) => {
    if (!raw) return null;
    try {
        return new URL(raw).origin;
    } catch {
        console.warn(`[serve-config] ignoring unparseable URL: ${raw}`);
        return null;
    }
};

// http(s) → ws(s) counterpart (and vice versa) so a host is usable for
// both transport schemes regardless of which scheme the env var used.
const schemeVariants = (origin) => {
    if (!origin) return [];
    if (origin.startsWith("https:")) return [origin, origin.replace(/^https:/, "wss:")];
    if (origin.startsWith("http:")) return [origin, origin.replace(/^http:/, "ws:")];
    if (origin.startsWith("wss:")) return [origin, origin.replace(/^wss:/, "https:")];
    if (origin.startsWith("ws:")) return [origin, origin.replace(/^ws:/, "http:")];
    return [origin];
};

const env = process.env;
const apiOrigin = originOf(env.VITE_API_BASE_URL) ?? "http://localhost:8890";
const djangoOrigin = originOf(env.VITE_DJANGO_URL) ?? apiOrigin;
const mediaOrigin = originOf(env.VITE_MEDIA_ROOT_DJANGO) ?? djangoOrigin;
const socketsOrigin = originOf(env.VITE_WS_BASE_URL) ?? "http://localhost:8889";
const collabOrigin = originOf(env.VITE_COLLAB_URL) ?? "ws://localhost:8891";
const posthogOrigin = originOf(env.VITE_POSTHOG_HOST);

// posthog-js lazy-loads its extension scripts (web-vitals,
// dead-clicks-autocapture, the /array/<key>/config bootstrap, session
// recorder, …) from a dedicated ASSETS subdomain, not the api_host:
// us.i.posthog.com → us-assets.i.posthog.com (same pattern for eu).
// connect-src needs both hosts or PostHog logs CSP violations on every page load in prod.
// Every customer of PostHog has scripts on that host, so script-src names the two paths
// posthog-js 1.467 loads from: its own files, and our project's configuration.
const posthogAssetsOrigin = posthogOrigin
    ? posthogOrigin.replace(
          /^(https?:\/\/)([a-z0-9-]+)\.i\.posthog\.com$/,
          "$1$2-assets.i.posthog.com"
      )
    : null;

const posthogKey = env.VITE_POSTHOG_KEY?.trim();
const posthogScripts = posthogAssetsOrigin
    ? [
          `${posthogAssetsOrigin}/static/`,
          /^\w+$/.test(posthogKey ?? "") && `${posthogAssetsOrigin}/array/${posthogKey}/`,
      ]
    : [];

// LiveKit, the media server of huddles (MIP-3532): only in a build with VITE_LIVEKIT_URL,
// the same address genos-api has as LIVEKIT_URL. Our own server is one host. On LiveKit
// Cloud the browser is sent to the nearest region and to another when one fails, each a
// host of its own (`<project>.<region>.production.livekit.cloud`). There are about 80, the
// list changes, and a policy can hold a wildcard only at the start, so it is the domain.
const livekitHosts = (raw) => {
    const origin = originOf(raw?.trim());
    if (!origin) return [];
    if (!/^(wss?|https?):\/\//.test(origin)) {
        console.warn("[serve-config] ignoring VITE_LIVEKIT_URL: not a ws(s) or http(s) address");
        return [];
    }
    return new URL(origin).hostname.endsWith(".livekit.cloud")
        ? ["https://*.livekit.cloud", "wss://*.livekit.cloud"]
        : schemeVariants(origin);
};

const uniq = (values) => [...new Set(values.filter(Boolean))];

// Third-party image hosts, besides our own origins (MIP-734).
//   *.giphy.com                   the GIF picker (media, media0..4)
//   avatars.githubusercontent.com GitHub avatars, from their own host
//   img.magnific.com              the ONE other host any existing note, task
//                                 body or chat message embeds (1 of 331
//                                 images, counted in production on
//                                 2026-11-01). Remove it if that image goes.
// An image from any other host no longer loads. If people start pasting
// external image URLs, the answer is an image proxy (fetch server-side
// through the SSRF-guarded fetcher, serve from our media origin), not a
// longer list: see MIP-734.
const EXTERNAL_IMAGE_HOSTS = [
    "https://*.giphy.com",
    "https://avatars.githubusercontent.com",
    "https://img.magnific.com",
];

const livekit = livekitHosts(env.VITE_LIVEKIT_URL);

const connectSrc = uniq([
    "'self'",
    "blob:",
    apiOrigin,
    djangoOrigin,
    mediaOrigin,
    ...schemeVariants(socketsOrigin),
    ...schemeVariants(collabOrigin),
    posthogOrigin,
    posthogAssetsOrigin,
    ...livekit,
]);

// Cloudflare Turnstile on the sign-in forms (MIP-2294): its script and its iframe, and only
// in a build that has the site key.
const turnstileOrigin = env.VITE_TURNSTILE_SITE_KEY?.trim()
    ? "https://challenges.cloudflare.com"
    : null;

// Overridable so a test can write somewhere other than a real build's dist/.
const outDir = process.env.SERVE_CONFIG_OUT_DIR || join(root, "dist");

// The boot guard runs before any file of the app (MIP-3879), so it is inline and allowed by the
// hash of exactly what is served: the built page, or the source page where nothing is built.
const builtPage = join(outDir, "index.html");
const page = readFileSync(existsSync(builtPage) ? builtPage : join(root, "index.html"), "utf8");
const bootGuard = /<script data-boot-guard>([\s\S]*?)<\/script>/.exec(page)?.[1];
if (!bootGuard) throw new Error("[serve-config] no boot guard script in index.html");
const bootGuardHash = `'sha256-${createHash("sha256")
    .update(bootGuard.replace(/\r\n?/g, "\n"))
    .digest("base64")}'`;

// The hash of every import map the built pages carry (index.html, and the public pages copied
// from it). A map that no page carries, or that is not allowed, leaves the app unable to load,
// so the build stops instead.
const importMapHashes = () => {
    const pages = [join(outDir, "index.html")];
    const seo = join(outDir, "_seo");
    if (existsSync(seo)) {
        for (const name of readdirSync(seo, { recursive: true })) {
            if (String(name).endsWith(".html")) pages.push(join(seo, String(name)));
        }
    }
    const hashes = pages.filter(existsSync).flatMap((file) => {
        const found = readFileSync(file, "utf8").matchAll(
            /<script type="importmap">([\s\S]*?)<\/script>/g
        );
        return [...found].map(
            ([, map]) => `'sha256-${createHash("sha256").update(map).digest("base64")}'`
        );
    });
    if (hashes.length === 0 && existsSync(join(outDir, "importmap.json"))) {
        throw new Error("[serve-config] importmap.json is there, but no page carries the map");
    }
    return uniq(hashes);
};

// The background blur of huddles (MIP-3897) is WebAssembly, served from here. This lets it be
// compiled; it does not let text be run as script.
const wasm = livekit.length ? "'wasm-unsafe-eval'" : null;

const csp = [
    `default-src 'self'`,
    `script-src ${uniq(["'self'", wasm, bootGuardHash, ...importMapHashes(), ...posthogScripts, turnstileOrigin]).join(" ")}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src ${uniq(["'self'", "data:", "blob:", djangoOrigin, mediaOrigin, ...EXTERNAL_IMAGE_HOSTS]).join(" ")}`,
    `font-src 'self' data:`,
    `connect-src ${connectSrc.join(" ")}`,
    `media-src ${uniq(["'self'", "blob:", "data:", djangoOrigin, mediaOrigin]).join(" ")}`,
    `worker-src 'self' blob:`,
    `frame-src ${uniq([`${djangoOrigin}/h/`, turnstileOrigin]).join(" ")}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
].join("; ");

const config = {
    rewrites: [{ source: "**", destination: "/index.html" }],
    // NOTE: do NOT add serve-handler's `etag` key here — the serve CLI's
    // serve.json schema rejects unknown properties and the process
    // refuses to boot ("must NOT have additional properties"). It
    // already sends an ETag on every response, which is what makes the
    // `no-cache` default below cost a 304 rather than a re-download.
    //
    // Header rules are matched against the RESOLVED file path (so SPA
    // routes rewritten to /index.html hit the "**" rule as index.html),
    // and every matching rule applies in order — later same-key values
    // overwrite earlier ones. That makes "no-cache by default, longer
    // for specific paths" expressible as rule order.
    headers: [
        {
            source: "**",
            headers: [
                { key: "Content-Security-Policy", value: csp },
                { key: "X-Content-Type-Options", value: "nosniff" },
                { key: "X-Frame-Options", value: "DENY" },
                { key: "Referrer-Policy", value: "same-origin" },
                // Every genosai.dev host is HTTPS-only, so subdomains too
                // (MIP-621), the same as genos-api sends. Not `preload`:
                // that is a hard-to-undo listing, a separate decision.
                { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
                // Huddles need the microphone, the camera and screen share. `self` is
                // this site alone: no frame of another site gets them, the HTML-note
                // frame (another origin) included.
                {
                    key: "Permissions-Policy",
                    value: "camera=(self), microphone=(self), display-capture=(self), geolocation=()",
                },
                // Always revalidate (cheap 304s via the etag). Without any
                // Cache-Control, browsers heuristically cached index.html
                // and kept serving a pre-deploy bundle after releases —
                // this also covers sw.js and manifest.webmanifest.
                //
                // App icons deliberately inherit this instead of getting
                // their own longer rule. They are NOT content-hashed, so a
                // rebrand changes the bytes behind an unchanged URL, and a
                // cached copy then outlives it. The failure that matters
                // isn't a stale favicon: an OS snapshots the icon when the
                // PWA is INSTALLED, so a stale copy at that moment gets
                // baked into the home-screen app permanently — you delete
                // it, re-add it, and the old artwork comes back, which
                // looks like the fix simply didn't work. A handful of
                // conditional requests is a fair price for that never
                // happening.
                { key: "Cache-Control", value: "no-cache" },
            ],
        },
        {
            // Everything under assets/ is Vite content-hashed — immutable.
            source: "assets/**",
            headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
        },
    ],
};

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "serve.json"), JSON.stringify(config, null, 4) + "\n");
console.log(`[serve-config] wrote ${join(outDir, "serve.json")}`);
console.log(`[serve-config] CSP: ${csp}`);
