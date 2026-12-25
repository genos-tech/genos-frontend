/**
 * The path of `href` when it stays inside this app, or null.
 *
 * Read the way the browser reads it, because a check of the text is not enough: `/.//host`,
 * `/\host` and a `/` followed by a tab are all `//host`, which is another site.
 */
export const inAppPath = (href: string | null | undefined): string | null => {
    if (!href) return null;
    try {
        const url = new URL(href, window.location.origin);
        if (url.origin !== window.location.origin || url.pathname.startsWith("//")) return null;
        return url.pathname + url.search + url.hash;
    } catch {
        return null;
    }
};
