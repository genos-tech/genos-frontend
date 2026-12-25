// @vitest-environment node
// The Content-Security-Policy and the build's inline import map (`build.chunkImportMap`): the
// real build script runs over a small output folder and the header it writes is read.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const SCRIPT = join(process.cwd(), "scripts", "generate-serve-config.mjs");
const dirs: string[] = [];

const scriptSrc = (files: Record<string, string>): string => {
    const out = mkdtempSync(join(tmpdir(), "serve-config-map-"));
    dirs.push(out);
    for (const [name, body] of Object.entries(files)) {
        mkdirSync(dirname(join(out, name)), { recursive: true });
        writeFileSync(join(out, name), body);
    }
    execFileSync("node", [SCRIPT], {
        env: { PATH: process.env.PATH ?? "", SERVE_CONFIG_OUT_DIR: out },
        stdio: "pipe",
    });
    const config = JSON.parse(readFileSync(join(out, "serve.json"), "utf8"));
    const csp: string = config.headers[0].headers.find(
        (h: { key: string }) => h.key === "Content-Security-Policy"
    ).value;
    return csp.split("; ").find((d) => d.startsWith("script-src"))!;
};

const page = (map: string) =>
    `<html><head><script type="importmap">${map}</script></head><body></body></html>`;
const hashOf = (text: string) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

const MAP = '{"imports":{"/assets/a-11111111.js":"/assets/a-22222222.js"}}';
const OTHER = '{"imports":{}}';

afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

describe("script-src and the import map", () => {
    it("allows the map in index.html by its hash, and no other inline script", () => {
        const src = scriptSrc({ "index.html": page(MAP), "importmap.json": MAP });
        expect(src).toBe(`script-src 'self' ${hashOf(MAP)}`);
    });

    it("names each map once, those of the public pages included", () => {
        const src = scriptSrc({
            "index.html": page(MAP),
            "importmap.json": MAP,
            "_seo/en/a.html": page(MAP),
            "_seo/ja/b.html": page(OTHER),
        });
        expect(src).toBe(`script-src 'self' ${hashOf(MAP)} ${hashOf(OTHER)}`);
    });

    it("fails the build when there is a map that no page carries", () => {
        expect(() =>
            scriptSrc({ "index.html": "<html></html>", "importmap.json": MAP })
        ).toThrow();
    });

    it("is as before for a build without a map", () => {
        expect(scriptSrc({ "index.html": "<html></html>" })).toBe("script-src 'self'");
    });
});
