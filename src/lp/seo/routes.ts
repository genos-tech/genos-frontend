import { APP_URL } from "../kit/links";
import { DESKTOP_DOWNLOAD_ON } from "./desktopDownload";

/**
 * The public marketing routes, in one place: what the sitemap lists, which of
 * them have a Japanese and an English version, and what `useDocumentMeta` may
 * claim about each (canonical, hreflang).
 *
 * Deliberately a plain module with no React and no copy imports: the sitemap
 * plugin (scripts/lpSeo.ts) runs in the build's Node process, and a route added
 * to `main.tsx` without being added here fails `lpSeoRoutes.test.ts`, so the
 * sitemap cannot quietly fall behind the router.
 */

/** The origin every canonical, hreflang, og:url and sitemap entry is built on. */
export const SITE_ORIGIN = APP_URL;

/** Share card, 1200x630, in `public/`. Regenerate with `npm run seo:share-image`. */
export const SHARE_IMAGE_PATH = "/genos-share.png";
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/**
 * How a page relates to the ja/en toggle:
 *  - `toggle`: the whole page switches language, so it has two versions
 *    (`/path` for English, `/ja/path` for Japanese; `?lang=ja` redirects to the latter) that
 *    point at each other with hreflang.
 *  - `en-only`: written in English only (developer reference). A blog article is one URL in one
 *    language too; a Japanese post has its own slug (`HeadSpec.article`).
 *  - `bilingual`: one URL that carries both languages at once (the legal
 *    pages: Japanese is the operative text, English a summary). No alternates.
 */
export type LangMode = "toggle" | "en-only" | "bilingual";

export interface LpRoute {
    path: string;
    langs: LangMode;
    /**
     * The address a crawler should treat as THE page when this route is an alias of
     * another (`/home` shows the same page as `/`). The canonical, og:url and hreflang
     * name that address; the sitemap lists it once, not the alias.
     */
    canonicalPath?: string;
}

/** Every public, indexable page that is a fixed path. `/blog/:slug` is added from the manifest. */
export const LP_ROUTES: readonly LpRoute[] = [
    // The home page lives at `/` for signed-out visitors (a signed-in visit goes to the app).
    // `/home` stays for existing links and points at `/`.
    { path: "/", langs: "toggle" },
    { path: "/home", langs: "toggle", canonicalPath: "/" },
    { path: "/for-research", langs: "toggle" },
    { path: "/for-teams", langs: "toggle" },
    { path: "/for-projects", langs: "toggle" },
    { path: "/for-students", langs: "toggle" },
    { path: "/features-guide", langs: "toggle" },
    { path: "/demo-guide", langs: "toggle" },
    { path: "/plans", langs: "toggle" },
    ...(DESKTOP_DOWNLOAD_ON ? [{ path: "/download", langs: "toggle" as const }] : []),
    { path: "/blog", langs: "toggle" },
    { path: "/developers", langs: "en-only" },
    { path: "/contact", langs: "toggle" },
    { path: "/support", langs: "toggle" },
    { path: "/migrate", langs: "toggle" },
    { path: "/integrations", langs: "toggle" },
    { path: "/use-cases", langs: "toggle" },
    { path: "/compare", langs: "toggle" },
    { path: "/about", langs: "toggle" },
    { path: "/docs", langs: "toggle" },
    { path: "/docs/quick-start", langs: "toggle" },
    { path: "/security", langs: "toggle" },
    { path: "/accessibility", langs: "toggle" },
    { path: "/changelog", langs: "toggle" },
    { path: "/privacy", langs: "bilingual" },
    { path: "/subprocessors", langs: "bilingual" },
    { path: "/cookies", langs: "bilingual" },
    { path: "/legal", langs: "bilingual" },
    { path: "/terms", langs: "bilingual" },
    { path: "/community-rules", langs: "bilingual" },
];

const BLOG_ARTICLE = /^\/blog\/[^/]+$/;
/** `/docs/<topic>`: one manual topic (MIP-2331). The topics come from the manual JSON. */
const DOCS_TOPIC = /^\/docs\/[a-z0-9-]+$/;

/** The path prefix of the Japanese version of a toggle page: `/ja/plans` is `/plans` in Japanese. */
export const JA_PREFIX = "/ja";

/**
 * Splits a leading `/ja` off a request path: `/ja/plans` is `{ ja: true, path: "/plans" }`, `/ja`
 * is `{ ja: true, path: "/" }`. Case-insensitive like the router; `/jam` and `/jaguar` are not
 * prefixed. Whether the rest is a page is for the caller (`routeFor`) to say.
 */
export const splitJaPrefix = (path: string): { ja: boolean; path: string } => {
    const m = /^\/ja(\/.*)?$/i.exec(path);
    if (!m) return { ja: false, path };
    const rest = (m[1] ?? "/").replace(/\/+$/, "");
    return { ja: true, path: rest === "" ? "/" : rest };
};

/** The route a path belongs to; a blog article has no toggle, a manual topic toggles. */
export const routeFor = (requested: string): LpRoute | undefined => {
    const path = splitJaPrefix(requested).path;
    const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
    // React Router matches case-insensitively, so `/Plans` is the plans page.
    const fixed = LP_ROUTES.find((r) => r.path === clean.toLowerCase());
    if (fixed) return fixed;
    if (BLOG_ARTICLE.test(clean.toLowerCase())) return { path: clean, langs: "en-only" };
    if (DOCS_TOPIC.test(clean.toLowerCase()))
        return { path: clean.toLowerCase(), langs: "toggle" };
    return undefined;
};

/**
 * Whether a path is the Japanese address of a public page (MIP-1749). The address then decides
 * the language, for the page's own copy and for the app's catalogs alike (MIP-4080). `/ja/signin`
 * and `/ja/workspace` are not pages, so nothing inside the app is affected.
 */
export const isJaPageAddress = (pathname: string): boolean => {
    const { ja, path } = splitJaPrefix(pathname);
    return ja && routeFor(path) !== undefined;
};

/**
 * Paths a crawler should not spend time on: the signed-in app and the auth
 * handoffs. `/` is not listed: it is the home page for signed-out visitors.
 * (robots.txt in `public/` mirrors this list; `lpSeoRoutes.test.ts` checks it.)
 */
export const ROBOTS_DISALLOW: readonly string[] = [
    "/workspace/",
    "/signin",
    "/signup",
    "/reset-password",
    "/oauth/",
    "/verify-email",
    "/accept-invite",
    "/jointeam",
    "/first-steps",
];
