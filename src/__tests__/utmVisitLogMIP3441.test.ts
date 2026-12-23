// @vitest-environment node
/**
 * MIP-3441: a page request through a tagged link writes one log line with the page and the tag,
 * and nothing about the person.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createSpaServer, visitLine } from "../../scripts/serve-spa.mjs";

const PERSON = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";
const PAGE = "<html><head></head><body></body></html>";

const lines: string[] = [];
let dist: string;
let server: Server;

beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "genos-visits-"));
    writeFileSync(join(dist, "index.html"), PAGE);
    mkdirSync(join(dist, "_seo"));
    writeFileSync(join(dist, "_seo", "home.html"), PAGE);
    writeFileSync(
        join(dist, "_seo", "manifest.json"),
        JSON.stringify([
            { lang: "en", path: "/", file: "_seo/home.html" },
            { lang: "en", path: "/blog/a-post", file: "_seo/home.html" },
        ])
    );
    server = createSpaServer(dist, { log: (line) => lines.push(line) });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
});

beforeEach(() => {
    lines.length = 0;
});

afterAll(() => {
    server.close();
    rmSync(dist, { recursive: true, force: true });
});

const hit = (path: string, method = "GET", headers: Record<string, string> = {}) =>
    new Promise<number | undefined>((resolve, reject) => {
        const { port } = server.address() as AddressInfo;
        const all = { "user-agent": PERSON, ...headers };
        request({ host: "127.0.0.1", port, path, method, headers: all }, (res) => {
            res.resume();
            res.on("end", () => resolve(res.statusCode));
        })
            .on("error", reject)
            .end();
    });

const written = () => lines.map((l) => JSON.parse(l.replace(/^utm-visit /, "")));

describe("tagged visit log", () => {
    it("writes the page and the tags, and nothing about the person", async () => {
        await hit("/blog/a-post?utm_source=x&utm_campaign=cmo&email=a@b.c", "GET", {
            cookie: "session=secret",
            "x-forwarded-for": "203.0.113.7",
        });
        expect(lines).toHaveLength(1);
        expect(written()[0]).toEqual({
            path: "/blog/a-post",
            source: "x",
            campaign: "cmo",
            bot: false,
        });
        expect(lines[0]).not.toMatch(/secret|203\.0\.113|Mozilla|a@b/);
    });

    it("writes nothing without a tag, for HEAD, for files and for app or unknown paths", async () => {
        await hit("/blog/a-post");
        await hit("/?utm_source=");
        await hit("/blog/a-post?utm_source=x", "HEAD");
        await hit("/index.html?utm_source=x");
        await hit("/workspace/tasks/12?utm_source=x");
        await hit("/no-such-page/someone@example.com?utm_source=x");
        expect(lines).toEqual([]);
    });

    it("counts the home page, an exact app route and a page seen again", async () => {
        await hit("/?utm_source=producthunt");
        await hit("/signup?utm_source=x");
        await hit("/?utm_source=producthunt", "GET", { "if-none-match": "*" });
        expect(written().map((v) => v.path)).toEqual(["/", "/signup", "/"]);
    });

    it("marks bots and keeps free text out of the tag", () => {
        const bot = (agent: string | undefined) =>
            JSON.parse(visitLine("/", "?utm_source=x", agent)!.slice("utm-visit ".length)).bot;
        expect(bot("Twitterbot/1.0")).toBe(true);
        expect(bot("Mozilla/5.0 (compatible; Foo/1.0; +https://foo.example)")).toBe(true);
        expect(bot(undefined)).toBe(true);
        expect(bot(PERSON)).toBe(false);
        expect(visitLine("/", "?utm_source=someone%40example.com", PERSON)).toContain(
            '"source":"other"'
        );
        expect(visitLine("/", `?utm_source=${"a".repeat(41)}`, PERSON)).toContain(
            '"source":"other"'
        );
    });
});
