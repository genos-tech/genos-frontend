// Static server for the built SPA (dist/), replacing `serve -s dist` (MIP-1988).
//
// Why not `serve`: it answers every unknown path with the one index.html and
// cannot look at the query string, so every public page shipped the same generic
// head and `?lang=ja` could never get a Japanese one. This server does what
// `serve -s` did, with one difference: for a public marketing route it answers
// with the copy of index.html that scripts/lpSeo.ts wrote for that page and
// language (dist/_seo/**, listed in dist/_seo/manifest.json), so a crawler or
// link preview that does not run JavaScript sees the page's own title,
// description, canonical, hreflang and share card.
//
// What is kept from `serve -s`: headers come from dist/serve.json (security headers, CSP,
// Cache-Control), gzip for text, ETag + 304. A file with a `.br` copy beside it
// (scripts/precompress.mjs) goes out as brotli to a browser that accepts it, and
// a page names the reader's language catalog in a `modulepreload` (MIP-2726). What changes: a missing file under
// /assets/ is a 404 (serve returned HTML there), /_seo/* is never served, and a path that is not a
// known route answers 404 (MIP-1748, a soft 404 otherwise) with the same index.html body, so
// the client's not-found page still renders. Known = a page in the SEO manifest (every public
// page, blog post and manual topic) or an app route in APP_ROUTES below.
// A page request whose link carries `utm_source` writes one log line (MIP-3441): the page, the tag
// and whether the client says it is a bot. No cookie, address, browser string or account.
//
// Node built-ins only. If the manifest is missing every route gets index.html,
// which is exactly the old behaviour.
//
// Japanese has its own address, `/ja/<page>` (`/ja` for the home page; MIP-1749): the same page
// with a Japanese head, so a link preview that drops `?lang=ja` still gets Japanese. `?lang=ja` on
// a page that has a Japanese version answers 301 to the `/ja/...` address (other query parameters
// kept), so shared links converge. `/ja/<page>` of a page with one language only (a blog post,
// the legal pages) answers 301 to the page itself; `/ja/<anything else>` is a 404.
//
// Usage: node scripts/serve-spa.mjs [distDir]   (listens on $PORT, default 3000)

import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzip } from "node:zlib";

const TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".rss": "application/rss+xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".mp4": "video/mp4",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".wasm": "application/wasm",
};
/**
 * Routes of the app itself (src/main.tsx, outside the public pages). `/workspace` is a prefix
 * (the app owns everything under it); the rest are exact. A test compares this list with the
 * router, so a route added there without being added here fails CI.
 */
export const APP_ROUTES = [
    "/signup",
    "/signin",
    "/reset-password",
    "/oauth/success",
    "/oauth/consent",
    "/oauth/app",
    "/oauth/app/return",
    "/verify-email",
    "/accept-invite",
    "/jointeam",
    // The first steps of a new person (MIP-4187).
    "/first-steps",
    // Where the phone app's web view waits (MIP-3847). With a 404 the app throws the view away.
    "/app/idle",
];
/** `/app/workspace`: what a screen of the phone app opens (MIP-3500). Its web view shows no page with an error status. */
export const APP_PREFIXES = ["/workspace", "/app/workspace"];

/** Whether the app can show something for this route key. `manifestPages` empty = no manifest: everything is known. */
export const isKnownRoute = (pathname, manifestPages) => {
    const key = routeKey(pathname);
    if (key === null) return false;
    return (
        manifestPages.size === 0 ||
        pickPage(manifestPages, pathname, "") !== null ||
        APP_ROUTES.includes(key) ||
        APP_PREFIXES.some((p) => key === p || key.startsWith(`${p}/`))
    );
};

const COMPRESSIBLE = /^(text\/|application\/(json|xml|manifest\+json|rss\+xml)|image\/svg)/;

/**
 * The Mac app's files (MIP-3503): the download page links `/desktop/<name>`, and a released app
 * reads its update feed there. Each is sent on to the latest published release, so where the files
 * are kept can change without a new page or a new app. Only these names.
 */
export const DESKTOP_FILES = [
    "Genos-mac-arm64.dmg",
    "Genos-mac-x64.dmg",
    "updates-mac-arm64.json",
    "updates-mac-x64.json",
];
const DESKTOP_RELEASE = "https://github.com/genos-tech/genos-desktop/releases/latest/download";

/** Which links open the phone app. Apple wants JSON, and the file has no extension. */
const APP_LINKS_FILE = "/.well-known/apple-app-site-association";

/** Header rules from serve.json. Only the two patterns the build writes are understood; anything else fails loudly. */
const loadHeaderRules = (dist) => {
    const file = join(dist, "serve.json");
    if (!existsSync(file)) return [];
    const rules = [];
    for (const rule of JSON.parse(readFileSync(file, "utf8")).headers ?? []) {
        if (rule.source !== "**" && rule.source !== "assets/**") {
            throw new Error(`serve-spa: unsupported serve.json header source "${rule.source}"`);
        }
        rules.push({
            prefix: rule.source === "**" ? "" : "/assets/",
            headers: rule.headers.map((h) => [h.key, h.value]),
        });
    }
    return rules;
};

const loadManifest = (dist) => {
    const file = join(dist, "_seo", "manifest.json");
    if (!existsSync(file)) return new Map();
    const map = new Map();
    for (const e of JSON.parse(readFileSync(file, "utf8"))) {
        map.set(`${e.lang}:${e.path}`, readFileSync(join(dist, e.file)));
    }
    return map;
};

/** The Japanese address of a page: `/plans` is `/ja/plans`, `/` is `/ja`. */
export const jaPath = (key) => (key === "/" ? "/ja" : `/ja${key}`);

/**
 * What to do with an address under the language path, given the pages of the manifest:
 * `{ page }` serve that Japanese file, `{ to }` redirect to a path, or null when the request is not
 * a `/ja` address at all. A `/ja` address that is not a page answers `{ page: null }` (a 404).
 */
export const resolveJaPath = (pages, pathname) => {
    const key = routeKey(pathname);
    // No manifest: every route is index.html, as before.
    if (pages.size === 0 || key === null || !(key === "/ja" || key.startsWith("/ja/")))
        return null;
    const rest = key === "/ja" ? "/" : key.slice(3);
    // Only a page that has both languages has a /ja address.
    if (pages.has(`en:${rest}`) && pages.has(`ja:${rest}`))
        return { page: pages.get(`ja:${rest}`) };
    // A one-language page answers at its own address: send the visitor there.
    if (pages.has(`en:${rest}`) || pages.has(`ja:${rest}`)) return { to: rest };
    return { page: null };
};

/** Where `?lang=ja` on this path should go, or null (no Japanese version, or not asked for). */
export const langParamRedirect = (pages, pathname, search) => {
    const key = routeKey(pathname);
    const params = new URLSearchParams(search);
    if (key === null || params.get("lang") !== "ja") return null;
    if (!(pages.has(`en:${key}`) && pages.has(`ja:${key}`))) return null;
    params.delete("lang");
    const rest = params.toString();
    return `${jaPath(key)}${rest ? `?${rest}` : ""}`;
};

/**
 * The route key a request path belongs to: decoded, lower-cased (the router matches
 * case-insensitively), no trailing slash. Returns null for a path that is not valid.
 */
export const routeKey = (pathname) => {
    let p;
    try {
        p = decodeURIComponent(pathname);
    } catch {
        return null;
    }
    if (p.includes("\0")) return null;
    p = p.toLowerCase();
    return p.length > 1 ? p.replace(/\/+$/, "") : p;
};

/** Which prerendered page answers (path, query), or null for plain index.html. */
export const pickPage = (pages, pathname, search) => {
    const key = routeKey(pathname);
    if (key === null) return null;
    const wantJa = new URLSearchParams(search).get("lang") === "ja";
    // `lang=ja` only has its own file on pages that toggle; elsewhere the English file is right.
    // A Japanese blog post is the reverse: one address, and only a Japanese file.
    return (
        (wantJa && pages.get(`ja:${key}`)) ||
        pages.get(`en:${key}`) ||
        pages.get(`ja:${key}`) ||
        null
    );
};

/**
 * The non-English catalog a page load is likely to ask for: `?lang=`, else the browser's first
 * language. A guess from what the request says; a language picked in the app is not visible
 * here, and a wrong guess costs one unused download.
 */
export const preferredLocale = (search, acceptLanguage) => {
    const asked = new URLSearchParams(search).get("lang");
    const first = String(acceptLanguage ?? "")
        .split(",")[0]
        .trim();
    return (asked || first).slice(0, 2).toLowerCase();
};

const loadLocaleChunks = (dist) => {
    const file = join(dist, "locale-chunks.json");
    return existsSync(file)
        ? new Map(Object.entries(JSON.parse(readFileSync(file, "utf8"))))
        : null;
};

/**
 * The part of a file a `Range` header asks for: `{ start, end }` (both included), "bad" when it lies
 * outside the file, or null for no range or a form we answer with the whole file (several parts).
 */
export const parseRange = (header, size) => {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(header ?? "").trim());
    if (!match || (match[1] === "" && match[2] === "")) return null;
    const last = size - 1;
    // `bytes=-500`: the last 500 bytes.
    const start = match[1] === "" ? Math.max(0, size - Number(match[2])) : Number(match[1]);
    const end = match[1] === "" || match[2] === "" ? last : Math.min(Number(match[2]), last);
    return start > last || start > end ? "bad" : { start, end };
};

/** A link tag as the log may hold it: short and without free text (no `@`, space or `/`). */
const tagValue = (value) => {
    const v = String(value ?? "").toLowerCase();
    if (v === "") return null;
    return /^[a-z0-9._-]{1,40}$/.test(v) ? v : "other";
};

const BOT_AGENTS =
    /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|curl|wget|python|http-client|monitor|\+http/i;

/**
 * The log line for a visit through a tagged link, or null without `utm_source`. The user agent is
 * only asked whether it is a bot; it is not written.
 */
export const visitLine = (pathname, search, userAgent) => {
    const params = new URLSearchParams(search);
    const source = tagValue(params.get("utm_source"));
    if (!source) return null;
    const campaign = tagValue(params.get("utm_campaign"));
    const agent = String(userAgent ?? "");
    return `utm-visit ${JSON.stringify({
        path: routeKey(pathname),
        source,
        ...(campaign && { campaign }),
        bot: agent === "" || BOT_AGENTS.test(agent),
    })}`;
};

export const createSpaServer = (distDir, { log = console.log } = {}) => {
    const dist = resolve(distDir);
    const rules = loadHeaderRules(dist);
    const pages = loadManifest(dist);
    const indexHtml = readFileSync(join(dist, "index.html"));
    const gzCache = new Map();
    const localeChunks = loadLocaleChunks(dist);
    const hintedPages = new Map();

    /** `page` with the preload of `locale`'s catalog, or as it is when there is none. */
    const hinted = (page, locale) => {
        const chunk = localeChunks?.get(locale);
        if (!chunk) return page;
        let byLocale = hintedPages.get(page);
        if (!byLocale) hintedPages.set(page, (byLocale = new Map()));
        let out = byLocale.get(locale);
        if (!out) {
            const tag = `<link rel="modulepreload" crossorigin href="${chunk}">`;
            out = Buffer.from(page.toString("utf8").replace("</head>", () => `${tag}</head>`));
            byLocale.set(locale, out);
        }
        return out;
    };

    const etagOf = (buf) => `"${createHash("sha1").update(buf).digest("base64url").slice(0, 27)}"`;

    const send = (req, res, status, body, type, extra = {}, etag) => {
        const url = new URL(req.url, "http://x");
        for (const rule of rules) {
            if (url.pathname.startsWith(rule.prefix) || rule.prefix === "") {
                for (const [k, v] of rule.headers) res.setHeader(k, v);
            }
        }
        for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
        res.setHeader("Content-Type", type);
        res.setHeader("Vary", res.getHeader("Vary") ?? "Accept-Encoding");
        if (etag) {
            res.setHeader("ETag", etag);
            if (req.headers["if-none-match"] === etag) {
                res.statusCode = 304;
                return res.end();
            }
        }
        // Safari plays a film only from a server that answers byte ranges (MIP-3219).
        if (status === 200 && type.startsWith("video/")) {
            res.setHeader("Accept-Ranges", "bytes");
            const ifRange = req.headers["if-range"];
            const range =
                ifRange && ifRange !== etag ? null : parseRange(req.headers.range, body.length);
            if (range === "bad") {
                res.statusCode = 416;
                res.setHeader("Content-Range", `bytes */${body.length}`);
                return res.end();
            }
            if (range) {
                res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${body.length}`);
                status = 206;
                body = body.subarray(range.start, range.end + 1);
            }
        }
        const encodedAlready = extra["Content-Encoding"] === "br";
        const wantsGzip = /\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""));
        const finish = (buf, encoded) => {
            if (encoded) res.setHeader("Content-Encoding", "gzip");
            res.setHeader("Content-Length", buf.length);
            res.statusCode = status;
            res.end(req.method === "HEAD" ? undefined : buf);
        };
        if (!encodedAlready && wantsGzip && COMPRESSIBLE.test(type) && body.length > 1024) {
            const cacheKey = etag ?? null;
            const hit = cacheKey && gzCache.get(cacheKey);
            if (hit) return finish(hit, true);
            return gzip(body, (err, zipped) => {
                if (err) return finish(body, false);
                if (cacheKey) gzCache.set(cacheKey, zipped);
                finish(zipped, true);
            });
        }
        finish(body, false);
    };

    // Never stored: the file rules above would let a browser keep the "not found" of an asset
    // for a year, and a reload would not ask again (MIP-3879).
    const notFound = (req, res) =>
        send(req, res, 404, Buffer.from("Not found"), "text/plain; charset=utf-8", {
            "Cache-Control": "no-store",
        });

    const fileCache = new Map();
    const readStatic = (abs, st) => {
        const key = `${abs}:${st.size}:${st.mtimeMs}`;
        let entry = fileCache.get(key);
        if (!entry) {
            const buf = readFileSync(abs);
            entry = { buf, etag: etagOf(buf) };
            // Bounded: the build has a few hundred files, so this only guards a pathological loop.
            if (fileCache.size > 2000) fileCache.clear();
            fileCache.set(key, entry);
        }
        return entry;
    };

    return createServer((req, res) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
            res.statusCode = 405;
            res.setHeader("Allow", "GET, HEAD");
            return res.end();
        }
        let url;
        try {
            url = new URL(req.url, "http://x");
        } catch {
            res.statusCode = 400;
            return res.end();
        }
        const key = routeKey(url.pathname);
        if (key === null) {
            res.statusCode = 400;
            return res.end();
        }
        const decoded = decodeURIComponent(url.pathname);
        if (key === "/_seo" || key.startsWith("/_seo/")) return notFound(req, res);
        if (key.startsWith("/desktop/")) {
            const name = DESKTOP_FILES.find((file) => url.pathname === `/desktop/${file}`);
            if (!name) return notFound(req, res);
            // Not kept by the browser: "latest" moves with each release.
            return send(req, res, 302, Buffer.from(""), "text/plain; charset=utf-8", {
                Location: `${DESKTOP_RELEASE}/${name}`,
                "Cache-Control": "no-store",
            });
        }

        // A real file in dist (never a directory, never outside it).
        const abs = resolve(join(dist, decoded));
        if (abs.startsWith(dist + sep) && existsSync(abs) && statSync(abs).isFile()) {
            const type =
                decoded === APP_LINKS_FILE
                    ? TYPES[".json"]
                    : (TYPES[extname(abs).toLowerCase()] ?? "application/octet-stream");
            const packed = `${abs}.br`;
            const brotli =
                /\bbr\b/.test(String(req.headers["accept-encoding"] ?? "")) && existsSync(packed);
            const file = brotli ? packed : abs;
            const entry = readStatic(file, statSync(file));
            const extra = brotli ? { "Content-Encoding": "br" } : {};
            return send(req, res, 200, entry.buf, type, extra, entry.etag);
        }
        // A missing built asset is a 404, not the SPA shell.
        if (key.startsWith("/assets/")) return notFound(req, res);

        const vary = { Vary: "Accept-Encoding, Accept-Language" };
        const redirect = (to) =>
            send(req, res, 301, Buffer.from(""), "text/plain; charset=utf-8", {
                ...vary,
                Location: to,
            });

        const ja = resolveJaPath(pages, url.pathname);
        if (ja?.to) return redirect(`${ja.to}${url.search}`);
        const toJa = ja ? null : langParamRedirect(pages, url.pathname, url.search);
        if (toJa) return redirect(toJa);

        const page = ja ? ja.page : pickPage(pages, url.pathname, url.search);
        // Only addresses that are fixed text: a public page, or one of the app's exact routes.
        // Anything under a prefix (/workspace/...) or unknown could hold ids, so it is not written.
        if (req.method === "GET" && (page || APP_ROUTES.includes(key))) {
            const line = visitLine(url.pathname, url.search, req.headers["user-agent"]);
            if (line) log(line);
        }
        const shown = page ?? indexHtml;
        const body = hinted(
            shown,
            preferredLocale(ja?.page ? "?lang=ja" : url.search, req.headers["accept-language"])
        );
        const known = ja ? ja.page !== null : isKnownRoute(url.pathname, pages);
        // No ETag on a 404: a conditional request must not turn it into a 304.
        return send(
            req,
            res,
            known ? 200 : 404,
            body,
            TYPES[".html"],
            vary,
            known ? etagOf(body) : undefined
        );
    });
};

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
    const server = createSpaServer(process.argv[2] ?? "dist");
    const port = Number(process.env.PORT ?? 3000);
    server.listen(port, "0.0.0.0", () => console.log(`serve-spa: listening on ${port}`));
    // Railway sends SIGTERM on deploy: close and exit promptly (MIP-921).
    for (const sig of ["SIGTERM", "SIGINT"]) {
        process.on(sig, () => {
            server.close(() => process.exit(0));
            setTimeout(() => process.exit(0), 2000).unref();
        });
    }
}
