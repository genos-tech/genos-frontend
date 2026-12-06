/**
 * /use-cases (MIP-1255): the route is in the SEO manifest and answers 200 with its own title in both
 * languages; every picture and link the copy names exists; the forbidden words stay out.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { blogBodies } from "../../scripts/lpSeo";
import { createSpaServer } from "../../scripts/serve-spa.mjs";
import articlesManifest from "../lp/blog/articles.json";
import { USE_CASES_COPY } from "../lp/copy/useCases";
import { SHOT_NAMES } from "../lp/kit/shots";
import { SEGMENTS } from "../lp/segments";
import { buildSeoPages } from "../lp/seo/pageHeads";
import { USE_CASES_META } from "../lp/seo/pageMeta";
import { routeFor } from "../lp/seo/routes";
import UseCasesPage from "../lp/UseCasesPage";

const root = resolve(__dirname, "../..");
const template = readFileSync(join(root, "index.html"), "utf8");
const articles = articlesManifest as Parameters<typeof buildSeoPages>[1];

const everyString = (v: unknown): string[] =>
    typeof v === "string"
        ? [v]
        : Array.isArray(v)
          ? v.flatMap(everyString)
          : v && typeof v === "object"
            ? Object.values(v).flatMap(everyString)
            : [];

let dist: string;
let server: Server;
let base: string;

beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "genos-usecases-"));
    writeFileSync(join(dist, "index.html"), template);
    const pages = buildSeoPages(template, articles, {}, blogBodies(root));
    for (const p of pages) {
        mkdirSync(dirname(join(dist, p.file)), { recursive: true });
        writeFileSync(join(dist, p.file), p.html);
    }
    writeFileSync(
        join(dist, "_seo", "manifest.json"),
        JSON.stringify(pages.map(({ path, lang, file }) => ({ path, lang, file })))
    );
    server = createSpaServer(dist);
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
    server.close();
    rmSync(dist, { recursive: true, force: true });
});

describe("/use-cases route", () => {
    it("is a public toggle route", () => {
        expect(routeFor("/use-cases")?.langs).toBe("toggle");
    });

    it.each([
        ["en", "/use-cases"],
        ["ja", "/use-cases?lang=ja"],
    ] as const)(
        "%s: is in the manifest and answers 200 with its own title",
        async (lang, target) => {
            const res = await fetch(base + target);
            expect(res.status).toBe(200);
            const doc = new DOMParser().parseFromString(await res.text(), "text/html");
            expect(doc.title).toBe(USE_CASES_META[lang].title);
            expect(doc.title).not.toBe(template.match(/<title>([^<]*)<\/title>/)?.[1]);
        }
    );
});

describe("use cases copy", () => {
    it.each(["en", "ja"] as const)("%s: four cases, real pictures, real pages", (lang) => {
        const { cases } = USE_CASES_COPY[lang];
        expect(cases.map((c) => c.id)).toEqual(["research", "product", "agency", "student"]);
        for (const c of cases) {
            expect(c.steps.length).toBeGreaterThanOrEqual(3);
            expect(c.shots.length).toBeGreaterThan(0);
            expect(routeFor(SEGMENTS[c.segment].route), c.id).toBeDefined();
            for (const s of c.shots) {
                expect(SHOT_NAMES).toContain(s.name);
                if (s.dark) expect(SHOT_NAMES).toContain(s.dark);
                for (const l of ["en", "ja"]) {
                    const file = resolve(root, `public/lp/shots/${l}/${s.name}.webp`);
                    expect(existsSync(file), file).toBe(true);
                }
            }
        }
    });

    it("keeps the forbidden words out, in copy and meta", () => {
        const forbidden =
            /ChatGPT|OpenAI|Gemini|Cursor|Secretary|秘書|only Genos|Genosだけ|\$|USD|円|Slackより|better than/i;
        for (const lang of ["en", "ja"] as const) {
            for (const s of [
                ...everyString(USE_CASES_COPY[lang]),
                ...everyString(USE_CASES_META[lang]),
            ]) {
                expect(s, s).not.toMatch(forbidden);
            }
        }
    });
});

describe("UseCasesPage", () => {
    it("renders the four flows, a picture each, and hides the TODO(copy) markers", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/use-cases"]}>
                <UseCasesPage />
            </MemoryRouter>
        );
        for (const id of ["research", "product", "agency", "student"]) {
            expect(container.querySelector(`section#${id} img`), id).not.toBeNull();
        }
        expect(container.textContent).not.toContain("TODO(copy)");
        expect(container.querySelector('a[href="/for-research"]')).not.toBeNull();
    });
});
