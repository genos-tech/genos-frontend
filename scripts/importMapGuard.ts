// Build-time check of the import map (`build.chunkImportMap`, which Vite marks experimental):
// every file name the built code uses must lead to a file of the build, through the map or as
// it stands. A name that leads nowhere is a screen that cannot load, so the build stops.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

// A quoted name of a built file (`./x-AbCd1234.js`, `assets/x-AbCd1234.css`): the eight hash
// characters keep ordinary text in the code from being taken for one.
const REFERENCE = /["'`](?:\.\/|\/?assets\/)([\w.-]*-[\w-]{8}\.(?:js|css))["'`]/g;

export const importMapProblems = (
    files: Record<string, string>,
    imports: Record<string, string>
): string[] => {
    const present = new Set(Object.keys(files).map((name) => `/${name}`));
    const problems = Object.entries(imports)
        .filter(([, file]) => !present.has(file))
        .map(([name, file]) => `the map points ${name} at ${file}, which is not there`);
    for (const [fileName, code] of Object.entries(files)) {
        if (!fileName.endsWith(".js")) continue;
        const names = new Set([...code.matchAll(REFERENCE)].map((m) => `/assets/${m[1]}`));
        for (const name of names) {
            if (present.has(imports[name] ?? name)) continue;
            problems.push(`${fileName} refers to ${name}, which is not there`);
        }
    }
    return problems;
};

export const importMapGuard = (): Plugin => ({
    name: "import-map-guard",
    apply: "build",
    // On the written files: the map and the code are final only then.
    writeBundle(options, bundle) {
        if (!bundle["importmap.json"]) return;
        const dir = options.dir ?? "dist";
        const files = Object.fromEntries(
            Object.keys(bundle)
                .filter((name) => name.startsWith("assets/") && !name.endsWith(".map"))
                .map((name) => [
                    name,
                    name.endsWith(".js") ? readFileSync(join(dir, name), "utf8") : "",
                ])
        );
        const { imports } = JSON.parse(readFileSync(join(dir, "importmap.json"), "utf8"));
        const problems = importMapProblems(files, imports);
        if (problems.length) {
            this.error(`[import-map-guard]\n${problems.slice(0, 20).join("\n")}`);
        }
    },
});
