// Serves the WebAssembly of the huddles' background blur from Genos itself (MIP-3897): copied
// into the build, and answered by the dev server, at the address `blurFiles.ts` names. The
// package's own loader asks for fixed file names, so they cannot be imported like other assets.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";

import { TASKS_VISION_DIR, TASKS_VISION_FILES } from "../src/features/huddle/blurFiles";

const source = (file: string): Buffer => {
    const entry = createRequire(import.meta.url).resolve("@mediapipe/tasks-vision");
    return readFileSync(join(dirname(entry), "wasm", file));
};

export const blurAssets = (): Plugin => ({
    name: "blur-assets",
    configureServer(server) {
        server.middlewares.use((request, response, next) => {
            const path = request.url?.split("?")[0];
            const file = TASKS_VISION_FILES.find(
                (name) => path === `/${TASKS_VISION_DIR}/${name}`
            );
            if (!file) return next();
            response.setHeader(
                "Content-Type",
                file.endsWith(".wasm") ? "application/wasm" : "text/javascript; charset=utf-8"
            );
            response.end(source(file));
        });
    },
    generateBundle() {
        for (const file of TASKS_VISION_FILES) {
            this.emitFile({
                type: "asset",
                fileName: `${TASKS_VISION_DIR}/${file}`,
                source: source(file),
            });
        }
    },
});
