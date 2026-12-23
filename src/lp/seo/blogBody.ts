/**
 * The text of the blog as plain HTML, written into the served copy of each blog page (MIP-2737).
 *
 * The head alone (MIP-1988) gives a crawler that does not run JavaScript a title and a
 * description, and an empty body: nothing to rank for. This puts the post itself inside
 * `#root`. React replaces it when the app mounts, so a visitor sees it only while the app
 * loads, where the page was blank before.
 *
 * Imported by the build (scripts/lpSeo.ts) and tests only, never by the app: it pulls in
 * `react-dom/server`, which does not belong in the browser bundle.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { BLOG_COPY } from "../copy/blog";
import { SITE_ORIGIN } from "./routes";

export interface BlogBodyArticle {
    slug: string;
    title: string;
    excerpt: string;
    publishedAt: string;
    language: string;
    translation?: string;
}

export interface StaticBody {
    /** Goes inside `<div id="root">`. */
    body: string;
    /** A JSON-LD object for `<head>`, already serialised and safe inside `<script>`. */
    jsonLd?: string;
    /** Keep the boot splash on screen and the text behind it (see `injectBody`). */
    behindSplash?: boolean;
}

// The app's stylesheet is already linked in <head> and resets headings and lists; these keep the
// text readable and stop a wide screenshot or table from pushing a phone sideways.
const STYLE =
    "<style>[data-blog-static]{max-width:44rem;margin:0 auto;padding:1.5rem 1rem;" +
    "line-height:1.7;overflow-wrap:anywhere}" +
    "[data-blog-static] h1{font-size:1.75rem;font-weight:700;line-height:1.3;margin:.5rem 0}" +
    "[data-blog-static] h2{font-size:1.3rem;font-weight:700;margin:2rem 0 .5rem}" +
    "[data-blog-static] p,[data-blog-static] pre{margin:.75rem 0}" +
    "[data-blog-static] ul{list-style:disc;padding-left:1.25rem}" +
    "[data-blog-static] ol{list-style:decimal;padding-left:1.25rem}" +
    "[data-blog-static] a{text-decoration:underline}" +
    "[data-blog-static] img{max-width:100%;height:auto}" +
    "[data-blog-static] table{display:block;overflow-x:auto}</style>";

const components: Components = {
    // A ```flow block is a list of steps on the page (BlogMarkdown); keep it a list here too.
    pre: ({ node, children }) => {
        const first = node?.children[0];
        const isFlow =
            first?.type === "element" && String(first.properties.className) === "language-flow";
        return isFlow
            ? createElement("div", null, children)
            : createElement("pre", null, children);
    },
    code: ({ className, children }) =>
        className === "language-flow"
            ? createElement(
                  "ol",
                  null,
                  String(children)
                      .trim()
                      .split("\n")
                      .map((step) => createElement("li", { key: step }, step))
              )
            : createElement("code", { className }, children),
};

const wrap = (markup: string): string => `${STYLE}<main data-blog-static>${markup}</main>`;

/** `<` escaped so a title can never close the surrounding `<script>`. */
const safeJson = (value: unknown): string => JSON.stringify(value).replace(/</g, "\\u003c");

export const articleBody = (article: BlogBodyArticle, markdown: string): StaticBody => {
    const lang = article.language === "ja" ? "ja" : "en";
    const date = new Date(`${article.publishedAt}T00:00:00Z`).toLocaleDateString(
        lang === "ja" ? "ja-JP" : "en-US",
        { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }
    );
    const el = createElement(
        "article",
        { lang: article.language },
        createElement(
            "p",
            null,
            createElement(
                "a",
                { href: lang === "ja" ? "/ja/blog" : "/blog" },
                BLOG_COPY[lang].back
            )
        ),
        createElement("h1", null, article.title),
        createElement("p", null, article.excerpt),
        createElement("p", null, createElement("time", { dateTime: article.publishedAt }, date)),
        createElement(ReactMarkdown, { components, remarkPlugins: [remarkGfm] }, markdown)
    );
    const url = `${SITE_ORIGIN}/blog/${article.slug}`;
    // Not marked for removal on mount: a crawler that runs JavaScript reads it from the rendered
    // page. It goes stale only after in-app navigation, which a crawler does not do.
    return {
        body: wrap(renderToStaticMarkup(el)),
        jsonLd: safeJson({
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: article.title,
            description: article.excerpt,
            datePublished: article.publishedAt,
            inLanguage: article.language,
            url,
            mainEntityOfPage: url,
            author: { "@type": "Person", name: "Kentaro Kamiya" },
            publisher: { "@id": `${SITE_ORIGIN}/#organization` },
        }),
    };
};

/** The index: a link to every post, so a crawler can reach each one from `/blog`. */
export const indexBody = (articles: readonly BlogBodyArticle[], heading: string): StaticBody => {
    const el = createElement(
        "div",
        null,
        createElement("h1", null, heading),
        createElement(
            "ul",
            null,
            articles.map((a) =>
                createElement(
                    "li",
                    { key: a.slug, lang: a.language },
                    createElement("a", { href: `/blog/${a.slug}` }, a.title),
                    createElement("p", null, a.excerpt)
                )
            )
        )
    );
    return { body: wrap(renderToStaticMarkup(el)) };
};
