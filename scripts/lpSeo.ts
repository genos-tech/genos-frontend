import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Plugin } from "vite";

import type { ChangelogEntry } from "../src/lp/changelog/changelog";
import { buildChangelogRss } from "../src/lp/changelog/rss";
import { BLOG_HEADING } from "../src/lp/copy/blog";
import { articleBody, indexBody, type BlogBodyArticle } from "../src/lp/seo/blogBody";
import { homeBody } from "../src/lp/seo/homeBody";
import { manualTopicHeads, manualTopicPaths, type ManualHeads } from "../src/lp/seo/manualHeads";
import { buildSeoPages, type BlogArticleHead, type BodyFor } from "../src/lp/seo/pageHeads";
import { buildSitemapXml, type SitemapArticle } from "../src/lp/seo/sitemap";
import type { Manual } from "../src/manual/manualSource";

// Emits `sitemap.xml` into the build output from the same route list the app
// uses (src/lp/seo/routes.ts) plus the blog manifest, so a new route or article
// is in the sitemap without anyone remembering to add it.
//
// Build-only, and it only ADDS one asset: it cannot change index.html, the
// bundle or serve.json, so it cannot break the deploy the way a change to how
// the site is served could. (A failure to read the manifest throws, on
// purpose: a build without a sitemap should be red, not silently shipped.)
//
// The manifest is read from disk rather than imported because the Node-side
// tsconfig has no JSON-module support.
const readManifest = (root: string): BlogArticleHead[] =>
    JSON.parse(readFileSync(join(root, "src/lp/blog/articles.json"), "utf8")) as BlogArticleHead[];

const readArticles = (root: string): SitemapArticle[] => {
    const manifest = JSON.parse(
        readFileSync(join(root, "src/lp/blog/articles.json"), "utf8")
    ) as Array<SitemapArticle>;
    return manifest.map(({ slug, publishedAt, language, translation }) => ({
        slug,
        publishedAt,
        language,
        translation,
    }));
};

// The changelog entries, read from disk for the same reason as the manifest above.
const readChangelog = (root: string): ChangelogEntry[] =>
    JSON.parse(
        readFileSync(join(root, "src/lp/changelog/entries.json"), "utf8")
    ) as ChangelogEntry[];

// The manual's topics per language, from the JSON the pages render. English must exist; Japanese
// is added when `manual.ja.json` is (MIP-2322), and until then its heads fall back to English.
const readManualHeads = (root: string): ManualHeads => {
    const heads: ManualHeads = {};
    for (const lang of ["en", "ja"] as const) {
        const file = join(root, `src/manual/manual.${lang}.json`);
        if (!existsSync(file)) {
            if (lang === "en") throw new Error("lp-seo: src/manual/manual.en.json is missing");
            continue;
        }
        heads[lang] = manualTopicHeads(JSON.parse(readFileSync(file, "utf8")) as Manual);
    }
    return heads;
};

/** The text of `/blog` (in both languages) and of each post, from the same snapshots the app shows. */
export const blogBodies = (root: string): BodyFor => {
    const articles = readManifest(root) as BlogBodyArticle[];
    // Newest first; posts of one day keep the manifest's order, as on the page.
    const newest = [...articles].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    return (path, lang) => {
        if (path === "/blog") {
            // The same list as the page (`listBlogArticlesFor`); the sitemap names every post.
            const english = newest.filter((a) => a.language === "en");
            const listed =
                lang === "en"
                    ? english
                    : [
                          ...newest.filter((a) => a.language === "ja"),
                          ...english.filter((a) => !a.translation),
                      ];
            return indexBody(listed, BLOG_HEADING[lang]);
        }
        const article = articles.find((a) => path === `/blog/${a.slug}`);
        if (!article) return undefined;
        const markdown = readFileSync(
            join(root, "src/lp/blog/articles", `${article.slug}.md`),
            "utf8"
        ).replace(/^<!--[\s\S]*?-->\s*/u, "");
        return articleBody(article, markdown);
    };
};

/** A page rendered from its component by `scripts/render-page-text.mjs` (MIP-3430). */
export interface RenderedText {
    path: string;
    lang: "en" | "ja";
    body: string;
}

/** Renders the other public pages in a process of their own: they need a browser's `window`. */
const renderPageText = (root: string): RenderedText[] => {
    const dir = mkdtempSync(join(tmpdir(), "lp-text-"));
    const out = join(dir, "pages.json");
    try {
        execFileSync(process.execPath, [join(root, "scripts/render-page-text.mjs"), out], {
            cwd: root,
            stdio: "inherit",
        });
        return JSON.parse(readFileSync(out, "utf8")) as RenderedText[];
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
};

/**
 * Every page that serves its text: the home page, the blog index, each post, and the pages in
 * `rendered`.
 */
export const pageBodies = (root: string, rendered: readonly RenderedText[] = []): BodyFor => {
    const blog = blogBodies(root);
    return (path, lang) => {
        if (path === "/" || path === "/home") return homeBody(lang);
        const page = rendered.find((r) => r.path === path && r.lang === lang);
        // Behind the loading screen, like the home page: a visitor never sees it.
        return page ? { body: page.body, behindSplash: true } : blog(path, lang);
    };
};

export const lpSeo = (): Plugin => {
    let root = process.cwd();
    return {
        name: "lp-seo",
        apply: "build",
        // After Vite's own HTML plugin, so `bundle["index.html"]` is the final file.
        enforce: "post",
        configResolved(config) {
            root = config.root;
        },
        generateBundle(_options, bundle) {
            this.emitFile({
                type: "asset",
                fileName: "sitemap.xml",
                source: buildSitemapXml(
                    readArticles(root),
                    manualTopicPaths(readManualHeads(root))
                ),
            });
            // changelog.rss from the same entries the /changelog page shows (MIP-1257).
            this.emitFile({
                type: "asset",
                fileName: "changelog.rss",
                source: buildChangelogRss(readChangelog(root)),
            });

            // One copy of index.html per public page and language with that page's head
            // written in (MIP-1988): a crawler or link preview that does not run JavaScript
            // gets the page's own title, description, canonical, hreflang and share card.
            // `scripts/serve-spa.mjs` picks the file by path and `?lang=`; the manifest
            // is the list of what exists. The bundle itself is untouched.
            const index = bundle["index.html"];
            if (!index || index.type !== "asset") {
                throw new Error("lp-seo: no index.html in the bundle to write page heads from");
            }
            const template = String(index.source);
            const pages = buildSeoPages(
                template,
                readManifest(root),
                readManualHeads(root),
                pageBodies(root, renderPageText(root))
            );
            for (const page of pages) {
                this.emitFile({ type: "asset", fileName: page.file, source: page.html });
            }
            const entries = pages.map(({ path, lang, file }) => ({ path, lang, file }));
            this.emitFile({
                type: "asset",
                fileName: "_seo/manifest.json",
                source: JSON.stringify(entries, null, 2),
            });
        },
    };
};
