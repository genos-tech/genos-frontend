// @vitest-environment node
/**
 * MIP-1748: an unknown path answers 404 (with the app shell, so the client not-found page still
 * renders); every known route answers 200. Runs against the real production build (`dist`, built
 * by `vite build`); skipped with a message when there is none. The route list is compared with
 * src/main.tsx so a new route cannot be forgotten in the server.
 */
import { existsSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { APP_PREFIXES, APP_ROUTES, createSpaServer } from "../../scripts/serve-spa.mjs";
import { WEB_PART_PREFIX } from "../features/webPart/webPart";
import { DESKTOP_DOWNLOAD_ON } from "../lp/seo/desktopDownload";
import { LP_ROUTES } from "../lp/seo/routes";

const root = resolve(__dirname, "../..");
const dist = resolve(root, "dist");
const built = existsSync(resolve(dist, "_seo", "manifest.json"));
const server = built ? createSpaServer(dist) : null;
let base = "";

beforeAll(async () => {
    if (!server) return;
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
    server?.close();
});

const status = async (path: string) => (await fetch(base + path)).status;

describe("route list vs router", () => {
    it("covers every path main.tsx registers", () => {
        const src = readFileSync(resolve(root, "src/main.tsx"), "utf8");
        const paths = [...src.matchAll(/path="([^"]+)"/g)].map((m) => m[1]);
        expect(paths.length).toBeGreaterThan(20);
        // Written with a constant there; the phone app opens only this part of it.
        expect(src).toContain("path={`${WEB_PART_PREFIX}/*`}");
        expect(APP_PREFIXES).toContain(`${WEB_PART_PREFIX}/workspace`);
        // Where the phone app's view waits: it takes a page with an error status for a failure.
        expect(APP_ROUTES).toContain(`${WEB_PART_PREFIX}/idle`);
        const lp = new Set(LP_ROUTES.map((r) => r.path));
        for (const p of paths) {
            if (p === "*" || p.includes(":")) continue;
            // Registered only when its switch is on (MIP-3503); off, a 404 is the right answer.
            if (p === "/download" && !DESKTOP_DOWNLOAD_ON) continue;
            const base = p.replace(/\/\*$/, "");
            const covered =
                lp.has(p) ||
                APP_ROUTES.includes(p) ||
                APP_PREFIXES.includes(base) ||
                // parameterised public routes (/blog/:slug, /docs/:topic) come from the manifest
                false;
            expect(covered, `${p} is in neither LP_ROUTES nor the server's app routes`).toBe(true);
        }
    });
});

describe.skipIf(!built)("status per path on the production build", () => {
    it("answers 200 for every public page, app route, and the crawler files", async () => {
        const paths = [
            ...LP_ROUTES.map((r) => r.path),
            "/blog/",
            "/PLANS",
            "/plans?lang=ja",
            ...APP_ROUTES,
            "/workspace",
            "/workspace/tasks/project/1/task/2",
            "/app/workspace/notes/my/1",
            "/robots.txt",
            "/sitemap.xml",
            "/index.html",
        ];
        for (const p of paths) expect(await status(p), p).toBe(200);
    });

    it("answers 200 for a built blog post and manual topic", async () => {
        const manifest = JSON.parse(readFileSync(resolve(dist, "_seo/manifest.json"), "utf8"));
        const dynamic = manifest
            .map((e: { path: string }) => e.path)
            .filter((p: string) => p.startsWith("/blog/") || p.startsWith("/docs/"));
        expect(dynamic.length).toBeGreaterThan(5);
        for (const p of dynamic) expect(await status(p), p).toBe(200);
    });

    it("answers 404 with the app shell for an unknown path", async () => {
        const shell = readFileSync(resolve(dist, "index.html"), "utf8");
        for (const p of [
            "/nope",
            "/features",
            "/demo",
            "/robots.txt.bak",
            "/blog/no-such-post-xyz",
            "/docs/no-such-topic",
            "/workspacex",
            "/a/b/c",
        ]) {
            const res = await fetch(base + p);
            expect(res.status, p).toBe(404);
            expect(res.headers.get("content-type")).toContain("text/html");
            expect(res.headers.get("etag")).toBeNull();
            expect((await res.text()).includes('<div id="root"'), p).toBe(true);
            expect(shell.includes('<div id="root"')).toBe(true);
        }
    });
});
