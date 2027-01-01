// Writes a brotli copy (`<file>.br`) beside every compressible build output, at the highest
// quality: it is paid once per build, and scripts/serve-spa.mjs sends the copy to any browser
// that accepts it (MIP-2726). HTML is left to the server, which compresses it as it answers.
//
// Usage: node scripts/precompress.mjs [distDir]   (runs as part of postbuild)

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants } from "node:zlib";

const brotli = promisify(brotliCompress);
const EXTENSIONS = new Set([
    ".js",
    ".mjs",
    ".css",
    ".json",
    ".svg",
    ".webmanifest",
    ".xml",
    ".wasm",
]);
/** Smaller than this, the server sends the file as it is. */
const MIN_BYTES = 1024;

const walk = (dir) =>
    readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
    });

export const precompress = async (dist) => {
    const files = walk(dist).filter(
        (f) => EXTENSIONS.has(extname(f)) && statSync(f).size > MIN_BYTES
    );
    // zlib runs on the libuv pool (4 threads), so this is as parallel as the pool is.
    await Promise.all(
        files.map(async (file) => {
            const body = readFileSync(file);
            const packed = await brotli(body, {
                params: {
                    [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
                    [constants.BROTLI_PARAM_SIZE_HINT]: body.length,
                },
            });
            writeFileSync(`${file}.br`, packed);
        })
    );
    return files.length;
};

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
    const count = await precompress(resolve(process.argv[2] ?? "dist"));
    console.log(`[precompress] wrote ${count} .br files`);
}
