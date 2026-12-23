// @vitest-environment node
/**
 * MIP-2726: brotli copies are written at build time and sent to browsers that accept them,
 * and a page names the reader's language catalog early.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliDecompressSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { precompress } from "../../scripts/precompress.mjs";
import { preconnectOrigin } from "../../scripts/resourceHints";
import { createSpaServer, parseRange } from "../../scripts/serve-spa.mjs";

const script = "console.log(1);\n".repeat(200);
let dist: string;
let server: Server;

beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "genos-static-"));
    writeFileSync(join(dist, "index.html"), "<html><head></head><body></body></html>");
    writeFileSync(join(dist, "locale-chunks.json"), '{"ja":"/assets/ja-abc.js"}');
    mkdirSync(join(dist, "assets"));
    writeFileSync(join(dist, "assets", "app-abc.js"), script);
    writeFileSync(join(dist, "assets", "small.js"), "1");
    mkdirSync(join(dist, "lp"));
    writeFileSync(join(dist, "lp", "clip.mp4"), "0123456789");
    await precompress(dist);
    server = createSpaServer(dist);
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
});

afterAll(() => {
    server.close();
    rmSync(dist, { recursive: true, force: true });
});

// `fetch` would decode the body, so the raw request.
const get = (path: string, headers: Record<string, string> = {}) =>
    new Promise<{ status?: number; headers: Record<string, unknown>; body: Buffer }>(
        (resolve, reject) => {
            const { port } = server.address() as AddressInfo;
            request({ host: "127.0.0.1", port, path, headers }, (res) => {
                const parts: Buffer[] = [];
                res.on("data", (d: Buffer) => parts.push(d));
                res.on("end", () =>
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(parts),
                    })
                );
            })
                .on("error", reject)
                .end();
        }
    );

describe("static delivery", () => {
    it("sends the brotli copy to a browser that accepts it", async () => {
        const res = await get("/assets/app-abc.js", { "accept-encoding": "gzip, br" });
        expect(res.headers["content-encoding"]).toBe("br");
        expect(res.headers["content-type"]).toContain("javascript");
        expect(res.headers.vary).toBe("Accept-Encoding");
        expect(brotliDecompressSync(res.body).toString()).toBe(script);
    });

    it("keeps gzip and plain answers for the rest", async () => {
        const gzip = await get("/assets/app-abc.js", { "accept-encoding": "gzip" });
        expect(gzip.headers["content-encoding"]).toBe("gzip");
        const plain = await get("/assets/app-abc.js");
        expect(plain.body.toString()).toBe(script);
        const small = await get("/assets/small.js", { "accept-encoding": "br" });
        expect(small.headers["content-encoding"]).toBeUndefined();
    });

    it("preloads the catalog of the reader's language only", async () => {
        const ja = await get("/workspace", { "accept-language": "ja,en;q=0.8" });
        expect(ja.body.toString()).toContain(
            '<link rel="modulepreload" crossorigin href="/assets/ja-abc.js"></head>'
        );
        expect(ja.headers.vary).toBe("Accept-Encoding, Accept-Language");
        const en = await get("/workspace", { "accept-language": "en-US,ja;q=0.8" });
        expect(en.body.toString()).not.toContain("modulepreload");
        const asked = await get("/workspace?lang=ja", { "accept-language": "en-US" });
        expect(asked.body.toString()).toContain("ja-abc.js");
    });

    it("connects early to a socket host on its http origin", () => {
        expect(preconnectOrigin("wss://collab.example.com/ws")).toBe("https://collab.example.com");
        expect(preconnectOrigin("https://api.example.com/api/v2")).toBe("https://api.example.com");
        expect(preconnectOrigin(undefined)).toBeNull();
    });
});

/** MIP-3219: Safari plays a film only from a server that answers byte ranges. */
describe("films", () => {
    it("answers a byte range with that part", async () => {
        const part = await get("/lp/clip.mp4", { range: "bytes=2-5", "accept-encoding": "gzip" });
        expect(part.status).toBe(206);
        expect(part.headers["content-type"]).toBe("video/mp4");
        expect(part.headers["content-range"]).toBe("bytes 2-5/10");
        expect(part.headers["content-length"]).toBe("4");
        expect(part.body.toString()).toBe("2345");
    });

    it("sends the whole film without a range, or when the film changed since", async () => {
        const whole = await get("/lp/clip.mp4");
        expect(whole.status).toBe(200);
        expect(whole.headers["accept-ranges"]).toBe("bytes");
        const stale = await get("/lp/clip.mp4", { range: "bytes=2-5", "if-range": '"old"' });
        expect(stale.status).toBe(200);
        expect(stale.body.toString()).toBe("0123456789");
    });

    it("refuses a range outside the film", async () => {
        const res = await get("/lp/clip.mp4", { range: "bytes=10-" });
        expect(res.status).toBe(416);
        expect(res.headers["content-range"]).toBe("bytes */10");
    });

    it("reads the forms browsers send", () => {
        expect(parseRange("bytes=0-", 10)).toEqual({ start: 0, end: 9 });
        expect(parseRange("bytes=0-1", 10)).toEqual({ start: 0, end: 1 });
        expect(parseRange("bytes=-3", 10)).toEqual({ start: 7, end: 9 });
        expect(parseRange("bytes=4-99", 10)).toEqual({ start: 4, end: 9 });
        expect(parseRange("bytes=0-1,4-5", 10)).toBeNull();
        expect(parseRange(undefined, 10)).toBeNull();
    });
});
