/**
 * What a crawler that does NOT run JavaScript receives (MIP-1988): for every URL
 * in sitemap.xml, the HTML the server returns carries that page's own title,
 * description, canonical, hreflang, `<html lang>` and share card.
 *
 * Builds the `_seo/**` files with the same function the Vite plugin uses (on the
 * repo's real index.html), serves them with the real server (scripts/serve-spa.mjs)
 * on a free port, and fetches every sitemap URL. No Vite build needed, so it is fast.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { blogBodies } from "../../scripts/lpSeo";
import { createSpaServer, pickPage, routeKey } from "../../scripts/serve-spa.mjs";
import articlesManifest from "../lp/blog/articles.json";
import { listBlogArticlesFor } from "../lp/blog/blog";
import { buildHeadTags } from "../lp/seo/head";
import { PRERENDER_ATTR } from "../lp/seo/injectHead";
import { buildSeoPages, headSpecFor } from "../lp/seo/pageHeads";
import { LP_ROUTES, SITE_ORIGIN, splitJaPrefix } from "../lp/seo/routes";
import { buildSitemapXml } from "../lp/seo/sitemap";

const root = resolve(__dirname, "../..");
const template = readFileSync(join(root, "index.html"), "utf8");
const articles = articlesManifest as Parameters<typeof buildSeoPages>[1];
const sitemapArticles = articles;

/** Pages that have no meta of their own yet: they keep index.html's generic head. Listed so a new gap fails here. */
const NO_OWN_META: string[] = [];

const sitemapUrls = [...buildSitemapXml(sitemapArticles).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => m[1].replace(/&amp;/g, "&")
);

let dist: string;
let server: Server;
let base: string;

beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "genos-seo-"));
    writeFileSync(join(dist, "index.html"), template);
    writeFileSync(join(dist, "robots.txt"), "User-agent: *\n");
    mkdirSync(join(dist, "assets"));
    writeFileSync(join(dist, "assets", "app-abc.js"), "console.log(1);\n".repeat(200));
    writeFileSync(
        join(dist, "serve.json"),
        JSON.stringify({
            headers: [
                { source: "**", headers: [{ key: "Cache-Control", value: "no-cache" }] },
                {
                    source: "assets/**",
                    headers: [
                        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
                    ],
                },
            ],
        })
    );
    const pages = buildSeoPages(template, articles, {}, blogBodies(root));
    for (const p of pages) {
        mkdirSync(dirname(join(dist, p.file)), { recursive: true });
        writeFileSync(join(dist, p.file), p.html);
    }
    writeFileSync(
        join(dist, "_seo", "manifest.json"),
        JSON.stringify(pages.map(({ path, lang, file }) => ({ path, lang, file })))
    );
    server = createSpaServer(dist);
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
    server.close();
    rmSync(dist, { recursive: true, force: true });
});

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
const attr = (doc: Document, selector: string, name: string) =>
    doc.head.querySelector(selector)?.getAttribute(name) ?? null;

describe("every sitemap URL is served with its own head", () => {
    it("lists the URLs it should", () => {
        // 13 toggle routes x2 + the rest, minus the /home alias, plus the articles
        expect(sitemapUrls.length).toBeGreaterThan(40);
    });

    for (const url of sitemapUrls) {
        const requested = new URL(url);
        const split = splitJaPrefix(requested.pathname);
        // `/ja/plans` is the Japanese `/plans`; the head is looked up by the page's own path.
        const u = { pathname: split.path, search: requested.search };
        const lang = split.ja ? "ja" : "en";
        const target = requested.pathname + requested.search;

        it(`${target}`, async () => {
            const res = await fetch(base + target);
            expect(res.status).toBe(200);
            expect(res.headers.get("content-type")).toContain("text/html");
            const doc = parse(await res.text());
            const spec = headSpecFor(u.pathname, lang, articles);
            if (!spec) {
                expect(NO_OWN_META).toContain(u.pathname);
                return;
            }
            // title, description, share card: exactly what the page sets after mount
            expect(doc.title).toBe(spec.title);
            const tags = buildHeadTags(spec);
            for (const tag of tags) {
                if (tag.kind === "meta") {
                    expect(attr(doc, `meta[${tag.attr}="${tag.key}"]`, "content")).toBe(
                        tag.content
                    );
                } else if (tag.rel === "canonical") {
                    expect(attr(doc, 'link[rel="canonical"]', "href")).toBe(tag.href);
                } else {
                    expect(
                        attr(doc, `link[rel="alternate"][hreflang="${tag.hreflang}"]`, "href")
                    ).toBe(tag.href);
                }
            }
            // exactly one of each, never a leftover generic tag next to the page's own
            expect(doc.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
            expect(doc.head.querySelectorAll("title")).toHaveLength(1);
            expect(doc.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
            expect(doc.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
            expect(doc.head.querySelectorAll('meta[property="og:url"]')).toHaveLength(1);
            expect(doc.head.querySelectorAll('meta[name="twitter:title"]')).toHaveLength(1);
            expect(attr(doc, 'meta[property="og:image"]', "content")).toBe(
                `${SITE_ORIGIN}/genos-share.png`
            );
            // the canonical is the sitemap URL itself, except for aliases and ?lang=ja on a page with no ja version
            expect(attr(doc, 'link[rel="canonical"]', "href")).toBe(url);
            // hreflang set (en, ja, x-default) wherever the page has two languages
            const toggles = LP_ROUTES.find((r) => r.path === u.pathname)?.langs === "toggle";
            const post = articles.find((a) => u.pathname === `/blog/${a.slug}`);
            expect(doc.head.querySelectorAll('link[rel="alternate"][hreflang]')).toHaveLength(
                toggles || post?.translation ? 3 : 0
            );
            // <html lang>: ja on the Japanese version of a toggling page, and on a Japanese post
            const japanese = (toggles && lang === "ja") || post?.language === "ja";
            expect(doc.documentElement.lang).toBe(japanese ? "ja" : "en");
            // everything else from index.html survives
            expect(doc.querySelector('script[type="application/ld+json"]')).not.toBeNull();
            expect(doc.querySelector('script[type="module"]')).not.toBeNull();
            expect(doc.getElementById("root")).not.toBeNull();
        });
    }
});

describe("the blog's text is in the served HTML", () => {
    const page = async (path: string) => parse(await (await fetch(base + path)).text());

    it.each(articles.map((a) => [a.slug, a] as const))("%s", async (slug, article) => {
        const doc = await page(`/blog/${slug}`);
        const root = doc.getElementById("root")!;
        expect(root.querySelector("h1")?.textContent).toBe(article.title);
        // The post itself, not only its title: its sections and a few hundred characters.
        expect(root.querySelectorAll("h2").length).toBeGreaterThan(1);
        expect(root.textContent!.length).toBeGreaterThan(800);
        expect(root.querySelector("article")?.getAttribute("lang")).toBe(article.language);
        // A flow reads as steps, not as a code block.
        expect(root.querySelector("code.language-flow")).toBeNull();
        const data = [...doc.querySelectorAll('script[type="application/ld+json"]')].map((s) =>
            JSON.parse(s.textContent!)
        );
        expect(data.find((d) => d["@type"] === "BlogPosting")?.headline).toBe(article.title);
    });

    it.each(["en", "ja"] as const)("links the same posts as the %s index", async (lang) => {
        const doc = await page(lang === "ja" ? "/ja/blog" : "/blog");
        const links = [...doc.querySelectorAll("#root a")].map((a) => a.getAttribute("href"));
        expect(links).toEqual(listBlogArticlesFor(lang).map((a) => `/blog/${a.slug}`));
    });

    it("puts no text in other pages' #root, only the boot splash", async () => {
        const root = (await page("/plans")).getElementById("root")!;
        expect(root.textContent!.trim()).toBe("");
        expect([...root.children].map((el) => el.id)).toEqual(["boot-splash"]);
    });
});

describe("pages without their own meta", () => {
    it("are exactly the ones listed (add a title and description, then remove the line)", () => {
        const without = [
            ...LP_ROUTES.map((r) => r.path).filter((p) => !headSpecFor(p, "en", articles)),
        ];
        expect(without.sort()).toEqual([...NO_OWN_META].sort());
    });
});

describe("serve-spa", () => {
    const get = (path: string, init?: RequestInit) => fetch(base + path, init);

    it("picks the Japanese file only where the page has one, whatever else is in the query", async () => {
        const ja = await (await get("/plans?utm=x&lang=ja")).text();
        expect(parse(ja).documentElement.lang).toBe("ja");
        const en = await (await get("/developers?lang=ja")).text();
        expect(parse(en).documentElement.lang).toBe("en");
        expect(attr(parse(en), 'link[rel="canonical"]', "href")).toBe(`${SITE_ORIGIN}/developers`);
    });

    it("matches the router: case, trailing slash, the /home alias", async () => {
        for (const p of ["/Plans", "/plans/", "/PLANS/"]) {
            const doc = parse(await (await get(p)).text());
            expect(attr(doc, 'link[rel="canonical"]', "href")).toBe(`${SITE_ORIGIN}/plans`);
        }
        const home = parse(await (await get("/home")).text());
        expect(attr(home, 'link[rel="canonical"]', "href")).toBe(`${SITE_ORIGIN}/`);
        const root = parse(await (await get("/")).text());
        expect(attr(root, 'link[rel="canonical"]', "href")).toBe(`${SITE_ORIGIN}/`);
    });

    it("keeps the SPA: app routes get the plain index.html with 200, unknown ones with 404 (MIP-1748)", async () => {
        for (const p of [
            "/workspace/chat/1",
            "/signin",
            "/no-such-page",
            "/blog/no-such-article",
        ]) {
            const res = await get(p);
            expect(res.status).toBe(p === "/workspace/chat/1" || p === "/signin" ? 200 : 404);
            const text = await res.text();
            expect(text).toBe(template);
            expect(text).not.toContain(PRERENDER_ATTR);
        }
    });

    it("serves real files, with serve.json headers, 404 for a missing asset, never the _seo copies", async () => {
        const robots = await get("/robots.txt");
        expect(robots.status).toBe(200);
        expect(robots.headers.get("cache-control")).toBe("no-cache");
        const asset = await get("/assets/app-abc.js", { headers: { "accept-encoding": "gzip" } });
        expect(asset.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
        expect(asset.headers.get("content-type")).toContain("javascript");
        const missing = await get("/assets/missing.js");
        expect(missing.status).toBe(404);
        // A browser must ask again at the next load: the file may be there by then (MIP-3879).
        expect(missing.headers.get("cache-control")).toBe("no-store");
        expect((await get("/_seo/en/plans.html")).status).toBe(404);
        expect((await get("/_seo/manifest.json")).status).toBe(404);
    });

    it("answers a conditional request with 304 and HEAD without a body", async () => {
        const first = await get("/plans");
        const etag = first.headers.get("etag");
        expect(etag).toBeTruthy();
        expect((await get("/plans", { headers: { "if-none-match": etag! } })).status).toBe(304);
        const head = await get("/plans", { method: "HEAD" });
        expect(head.status).toBe(200);
        expect(await head.text()).toBe("");
        expect((await get("/plans", { method: "POST" })).status).toBe(405);
    });

    it("refuses path traversal and bad escapes", async () => {
        const res = await get("/%2e%2e/%2e%2e/etc/passwd");
        expect(res.status).toBe(404); // the SPA shell (not a known route), never a file outside dist
        expect(await res.text()).toBe(template);
        expect((await get("/%E0%A4%A")).status).toBe(400);
    });

    it("routeKey and pickPage are pure", () => {
        expect(routeKey("/Plans/")).toBe("/plans");
        expect(routeKey("/")).toBe("/");
        expect(routeKey("/%zz")).toBeNull();
        expect(pickPage(new Map(), "/plans", "?lang=ja")).toBeNull();
    });
});

// Path-based Japanese addresses (MIP-1749): /ja/<page> is the Japanese page, ?lang=ja redirects to it.
describe("/ja/<page> addresses", () => {
    const get = (path: string) => fetch(base + path, { redirect: "manual" });
    const toggling = LP_ROUTES.filter((r) => r.langs === "toggle").map((r) => r.path);
    const onePage = LP_ROUTES.filter((r) => r.langs !== "toggle").map((r) => r.path);
    const ja = (p: string) => (p === "/" ? "/ja" : `/ja${p}`);

    it.each(toggling)(
        "%s: Japanese head at its /ja address, hreflang pair, no redirect",
        async (p) => {
            const res = await get(ja(p));
            expect(res.status).toBe(200);
            const doc = parse(await res.text());
            const spec = headSpecFor(p, "ja", articles)!;
            const canonicalPath = LP_ROUTES.find((r) => r.path === p)?.canonicalPath ?? p;
            const want = `${SITE_ORIGIN}${ja(canonicalPath)}`;
            expect(doc.title).toBe(spec.title);
            expect(doc.documentElement.lang).toBe("ja");
            expect(attr(doc, 'link[rel="canonical"]', "href")).toBe(want);
            expect(attr(doc, 'meta[property="og:url"]', "content")).toBe(want);
            expect(attr(doc, 'meta[property="og:locale"]', "content")).toBe("ja_JP");
            expect(attr(doc, 'link[rel="alternate"][hreflang="ja"]', "href")).toBe(want);
            expect(attr(doc, 'link[rel="alternate"][hreflang="en"]', "href")).toBe(
                `${SITE_ORIGIN}${canonicalPath}`
            );
            expect(attr(doc, 'link[rel="alternate"][hreflang="x-default"]', "href")).toBe(
                `${SITE_ORIGIN}${canonicalPath}`
            );
        }
    );

    it.each(toggling)("%s: the old English URL still answers 200, no redirect", async (p) => {
        const res = await get(p);
        expect(res.status).toBe(200);
        expect(parse(await res.text()).documentElement.lang).toBe("en");
    });

    it.each(toggling)(
        "%s?lang=ja is a 301 to the /ja address, which does not redirect again",
        async (p) => {
            const res = await get(`${p}?lang=ja`);
            expect(res.status).toBe(301);
            expect(res.headers.get("location")).toBe(ja(p));
            expect((await get(res.headers.get("location")!)).status).toBe(200);
        }
    );

    it("keeps other query parameters, handles case and a trailing slash", async () => {
        const res = await get("/Plans/?utm=x&lang=ja");
        expect(res.status).toBe(301);
        expect(res.headers.get("location")).toBe("/ja/plans?utm=x");
        expect((await get("/JA/Plans/")).status).toBe(200);
        const home = await get("/?lang=ja");
        expect(home.headers.get("location")).toBe("/ja");
        expect((await get("/ja/")).status).toBe(200);
    });

    it("does not redirect a page that has one language, with or without ?lang=ja", async () => {
        for (const p of onePage) {
            expect((await get(p)).status).toBe(200);
            expect((await get(`${p}?lang=ja`)).status).toBe(200);
        }
    });

    it("sends /ja/<one-language page> to the page itself", async () => {
        for (const p of onePage) {
            const res = await get(ja(p));
            expect(res.status).toBe(301);
            expect(res.headers.get("location")).toBe(p);
        }
        const post = articles.find((a) => a.language === "en")!;
        const res = await get(`/ja/blog/${post.slug}?x=1`);
        expect(res.status).toBe(301);
        expect(res.headers.get("location")).toBe(`/blog/${post.slug}?x=1`);
    });

    it("answers 404 for /ja/<anything that is not a page>, with the shell and no head of its own", async () => {
        for (const p of ["/ja/signin", "/ja/workspace", "/ja/nope", "/ja/blog/no-such-article"]) {
            const res = await get(p);
            expect(res.status).toBe(404);
            expect(await res.text()).toBe(template);
        }
        // a path that only starts with the letters
        expect((await get("/jam")).status).toBe(404);
    });

    it("every sitemap URL and every old public URL answers 200 or one 301 to a 200 (no loops)", async () => {
        const urls = [
            ...sitemapUrls.map((u) => new URL(u)).map((u) => u.pathname + u.search),
            ...toggling.flatMap((p) => [p, `${p}?lang=ja`]),
            ...onePage,
            ...articles.map((a) => `/blog/${a.slug}`),
        ];
        for (const u of urls) {
            let res = await get(u);
            if (res.status === 301) res = await get(res.headers.get("location")!);
            expect([u, res.status]).toEqual([u, 200]);
        }
    });

    it("the router and the server agree: a toggle page has a /ja file only when it has both languages", () => {
        const pages = buildSeoPages(template, articles, {}, blogBodies(root));
        const both = new Set(
            pages
                .filter(
                    (p) =>
                        p.lang === "ja" && pages.some((q) => q.path === p.path && q.lang === "en")
                )
                .map((p) => p.path)
        );
        for (const p of toggling) expect(both.has(p)).toBe(true);
        for (const p of onePage) expect(both.has(p)).toBe(false);
    });
});
