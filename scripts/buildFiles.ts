// Publishes what a build consists of, for `public/sw.js` to tell which stored code files are
// still in use: `dist/build-files.json` lists the files under /assets/ with an id, and the page
// (index.html, and so every copy lpSeo makes of it) names that id in a `genos-build` meta tag.
// `dist/build-hashes.json` adds the SHA-256 of each code file: the phone app keeps the code across
// its starts, and keeps a file only when it has the hash listed here (MIP-3847).

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

export const assetFiles = (fileNames: string[]): string[] =>
    fileNames
        .filter((name) => name.startsWith("assets/") && !name.endsWith(".map"))
        .map((name) => `/${name}`)
        .sort();

export const buildId = (files: string[]): string =>
    createHash("sha256").update(files.join("\n")).digest("hex").slice(0, 16);

/** The hash of each code file as it was written, by its address. */
export const codeHashes = (dir: string, files: string[]): Record<string, string> =>
    Object.fromEntries(
        files
            .filter((file) => /\.(js|css)$/.test(file))
            .map((file) => [
                file,
                createHash("sha256")
                    .update(readFileSync(join(dir, file)))
                    .digest("hex"),
            ])
    );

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
            const dir = options.dir ?? "dist";
            writeFileSync(join(dir, "build-files.json"), JSON.stringify({ build, files }));
            writeFileSync(
                join(dir, "build-hashes.json"),
                JSON.stringify({ build, files: codeHashes(dir, files) })
            );
        },
    };
};
