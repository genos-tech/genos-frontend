// Build-time hints so the browser starts earlier (MIP-2726):
//   * `preconnect` in index.html for the API, sockets and collab hosts, from the same VITE_* the
//     bundle is built with;
//   * dist/locale-chunks.json, the file name of each non-English catalog, so
//     scripts/serve-spa.mjs can name the reader's one in a `modulepreload`.
// lpSeo copies the finished index.html, so its pages carry the same tags.

import type { Plugin } from "vite";

const LOCALE_ENTRY = /\/src\/i18n\/locales\/(ja|es|fr|zh|ar|hi)\/index\.ts$/;

/** The https/http origin to connect to; a ws(s) URL shares the connection of its http(s) one. */
export const preconnectOrigin = (raw: string | undefined): string | null => {
    if (!raw) return null;
    try {
        const url = new URL(raw.replace(/^ws/, "http"));
        return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
    } catch {
        return null;
    }
};

export const resourceHints = (): Plugin => {
    let origins: string[] = [];
    return {
        name: "resource-hints",
        apply: "build",
        configResolved(config) {
            const env = config.env as Record<string, string | undefined>;
            const all = [env.VITE_API_BASE_URL, env.VITE_WS_BASE_URL, env.VITE_COLLAB_URL].map(
                preconnectOrigin
            );
            origins = [...new Set(all.filter((o): o is string => o !== null))];
        },
        // `use-credentials`: requests to these hosts carry credentials, and a connection
        // opened without them is not reused for those.
        transformIndexHtml: () =>
            origins.map((href) => ({
                tag: "link",
                attrs: { rel: "preconnect", href, crossorigin: "use-credentials" },
                injectTo: "head" as const,
            })),
        generateBundle(_options, bundle) {
            const chunks: Record<string, string> = {};
            for (const output of Object.values(bundle)) {
                if (output.type !== "chunk") continue;
                const locale = output.facadeModuleId?.match(LOCALE_ENTRY)?.[1];
                if (locale) chunks[locale] = `/${output.fileName}`;
            }
            this.emitFile({
                type: "asset",
                fileName: "locale-chunks.json",
                source: JSON.stringify(chunks),
            });
        },
    };
};
