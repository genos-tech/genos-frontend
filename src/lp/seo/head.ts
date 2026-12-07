import { JA_PREFIX, routeFor, SHARE_IMAGE_PATH, SHARE_IMAGE_SIZE, SITE_ORIGIN } from "./routes";

/** The two languages the marketing pages are written in (same as `Lang` in lpLang.ts). */
export type SeoLang = "ja" | "en";

export interface HeadSpec {
    title: string;
    description: string;
    ogTitle: string;
    ogDescription: string;
    /** Path of the page, e.g. `/plans` (no origin, no query). */
    path: string;
    /** The language the page is shown in, when it has one (drives hreflang and og:locale). */
    lang?: SeoLang;
    type?: "website" | "article";
    /** ISO date, for articles. */
    publishedTime?: string;
    /**
     * A blog article: the one language it is written in, and, when it has been written in both,
     * the two addresses (each its own page, so no `?lang=`).
     */
    article?: ArticleLang;
}

export interface ArticleLang {
    lang: SeoLang;
    /** Paths, e.g. `{ en: "/blog/x", ja: "/blog/x-ja" }`. */
    versions?: Record<SeoLang, string>;
}

export type HeadTag =
    | { kind: "meta"; attr: "name" | "property"; key: string; content: string }
    | { kind: "link"; rel: "canonical"; href: string }
    | { kind: "link"; rel: "alternate"; hreflang: string; href: string };

const OG_LOCALE: Record<SeoLang, string> = { ja: "ja_JP", en: "en_US" };

/**
 * The address a page is served at: `/path` for English, `/ja/path` for Japanese (`/ja` for the
 * home page). A path of its own, not `?lang=ja`, so a link preview that drops or ignores the
 * query string still gets the Japanese page (MIP-1749). `?lang=ja` still works and redirects here.
 */
export const servedPath = (path: string, lang: SeoLang = "en"): string =>
    lang === "ja" ? (path === "/" ? JA_PREFIX : `${JA_PREFIX}${path}`) : path;

/** The full URL of a page in a language: what canonical, og:url, hreflang and the sitemap name. */
export const pageUrl = (path: string, lang: SeoLang = "en"): string =>
    `${SITE_ORIGIN}${servedPath(path, lang)}`;

/**
 * Every head tag a public page should carry, as data. `useDocumentMeta` applies
 * them to the live document; tests assert on them directly.
 *
 * Canonical is the page's own URL in the language it is shown in, never a
 * different page: a Japanese page canonicalising to its English twin would
 * tell search engines to drop the Japanese one.
 */
export const buildHeadTags = (spec: HeadSpec): HeadTag[] => {
    const route = routeFor(spec.path);
    // The route's own path, so `/plans/` and `/Plans` canonicalise to `/plans`.
    const path = route?.canonicalPath ?? route?.path ?? spec.path;
    const toggles = route?.langs === "toggle";
    const lang = toggles ? (spec.lang ?? "en") : undefined;
    const url = pageUrl(path, lang);
    const image = `${SITE_ORIGIN}${SHARE_IMAGE_PATH}`;
    const m = (attr: "name" | "property", key: string, content: string): HeadTag => ({
        kind: "meta",
        attr,
        key,
        content,
    });

    const tags: HeadTag[] = [
        m("name", "description", spec.description),
        m("property", "og:type", spec.type ?? "website"),
        m("property", "og:site_name", "Genos"),
        m("property", "og:title", spec.ogTitle),
        m("property", "og:description", spec.ogDescription),
        m("property", "og:url", url),
        m("property", "og:image", image),
        m("property", "og:image:width", String(SHARE_IMAGE_SIZE.width)),
        m("property", "og:image:height", String(SHARE_IMAGE_SIZE.height)),
        m("property", "og:image:alt", "Genos"),
        m("name", "twitter:card", "summary_large_image"),
        m("name", "twitter:title", spec.ogTitle),
        m("name", "twitter:description", spec.ogDescription),
        m("name", "twitter:image", image),
        { kind: "link", rel: "canonical", href: url },
    ];
    if (lang) tags.push(m("property", "og:locale", OG_LOCALE[lang]));
    // English articles carry no og:locale, as before; a Japanese one says so.
    if (spec.article?.lang === "ja") tags.push(m("property", "og:locale", OG_LOCALE.ja));
    if (spec.type === "article" && spec.publishedTime) {
        tags.push(m("property", "article:published_time", spec.publishedTime));
    }
    const versions = spec.article?.versions;
    if (versions) {
        tags.push(
            { kind: "link", rel: "alternate", hreflang: "en", href: pageUrl(versions.en) },
            { kind: "link", rel: "alternate", hreflang: "ja", href: pageUrl(versions.ja) },
            { kind: "link", rel: "alternate", hreflang: "x-default", href: pageUrl(versions.en) }
        );
    }
    if (toggles) {
        tags.push(
            { kind: "link", rel: "alternate", hreflang: "en", href: pageUrl(path, "en") },
            { kind: "link", rel: "alternate", hreflang: "ja", href: pageUrl(path, "ja") },
            { kind: "link", rel: "alternate", hreflang: "x-default", href: pageUrl(path) }
        );
    }
    return tags;
};

/**
 * The `<html lang>` a page should set: only where the whole page, shell
 * included, follows the ja/en toggle. English-only and bilingual pages leave
 * the app's own value alone: their shell (header, footer) may still be shown
 * in Japanese, and the English text is already marked `lang="en"` in place.
 */
export const htmlLangFor = (path: string, lang?: SeoLang): SeoLang | undefined =>
    routeFor(path)?.langs === "toggle" ? (lang ?? "en") : undefined;

/** The head's language facts for a blog article, from its manifest entry. */
export const articleLangOf = (article: {
    slug: string;
    language: string;
    translation?: string;
}): ArticleLang => {
    const lang: SeoLang = article.language === "ja" ? "ja" : "en";
    if (!article.translation) return { lang };
    const own = `/blog/${article.slug}`;
    const other = `/blog/${article.translation}`;
    return {
        lang,
        versions: lang === "ja" ? { ja: own, en: other } : { en: own, ja: other },
    };
};
