/**
 * MIP-3503: the Mac app's download page exists only when its switch is on, and `/desktop/<file>`
 * sends a named file of the app on to the latest release.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { createSpaServer, DESKTOP_FILES } from "../../scripts/serve-spa.mjs";

const loadRoutes = async (value: string | undefined) => {
    vi.resetModules();
    vi.stubEnv("VITE_DESKTOP_DOWNLOAD", value);
    const { LP_ROUTES } = await import("../lp/seo/routes");
    const { headSpecFor } = await import("../lp/seo/pageHeads");
    return { paths: LP_ROUTES.map((r) => r.path), head: headSpecFor("/download", "ja") };
};

describe("the switch of the download page", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it.each([undefined, "", "false", "1"])("%s: no page in the site's list", async (value) => {
        const { paths, head } = await loadRoutes(value);
        expect(paths).not.toContain("/download");
        expect(head).toBeUndefined();
    });

    it("true: the page, with its own head", async () => {
        const { paths, head } = await loadRoutes("true");
        expect(paths).toContain("/download");
        expect(head?.title).toBe("Mac版 Genos をダウンロード | Genos");
    });
});

describe("the Mac app's files", () => {
    let dist: string;
    let server: Server;
    let base: string;
    beforeAll(async () => {
        dist = mkdtempSync(join(tmpdir(), "genos-desktop-files-"));
        writeFileSync(join(dist, "index.html"), "<html><head></head><body></body></html>");
        server = createSpaServer(dist);
        await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(() => {
        server.close();
        rmSync(dist, { recursive: true, force: true });
    });
    const get = (path: string) => fetch(base + path, { redirect: "manual" });

    it.each(DESKTOP_FILES)("%s is sent on to the latest release, and not kept", async (name) => {
        const res = await get(`/desktop/${name}`);
        expect(res.status).toBe(302);
        expect(res.headers.get("location")).toBe(
            `https://github.com/genos-tech/genos-desktop/releases/latest/download/${name}`
        );
        expect(res.headers.get("cache-control")).toBe("no-store");
    });

    it.each([
        "/desktop/other.zip",
        "/desktop/Genos-mac-arm64.dmg/x",
        "/desktop/..%2fGenos-mac-arm64.dmg",
        "/desktop/GENOS-MAC-ARM64.DMG",
        "/desktop/https://example.com",
    ])("%s is not found", async (path) => {
        const res = await get(path);
        expect(res.status).toBe(404);
        expect(res.headers.get("location")).toBeNull();
    });
});
