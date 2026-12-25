// Publishes what a build consists of, for `public/sw.js` to tell which stored code files are
// still in use: `dist/build-files.json` lists the files under /assets/ with an id, and the page
// (index.html, and so every copy lpSeo makes of it) names that id in a `genos-build` meta tag.

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

export const assetFiles = (fileNames: string[]): string[] =>
    fileNames
        .filter((name) => name.startsWith("assets/") && !name.endsWith(".map"))
        .map((name) => `/${name}`)
        .sort();

export const buildId = (files: string[]): string =>
    createHash("sha256").update(files.join("\n")).digest("hex").slice(0, 16);

export const buildFiles = (): Plugin => {
    let build = "";
    return {
        name: "build-files",
        apply: "build",
        transformIndexHtml: {
            order: "post",
            handler(_html, context) {
                build = buildId(assetFiles(Object.keys(context.bundle ?? {})));
                return [
                    {
                        tag: "meta",
                        attrs: { name: "genos-build", content: build },
                        injectTo: "head" as const,
                    },
                ];
            },
        },
        // The whole bundle is known here, files added after the page was written included.
        writeBundle(options, bundle) {
            const files = assetFiles(Object.keys(bundle));
            writeFileSync(
                join(options.dir ?? "dist", "build-files.json"),
                JSON.stringify({ build, files })
            );
        },
    };
};
