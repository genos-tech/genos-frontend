/**
 * /compare (MIP-1254): Genos next to Slack, Notion and Jira. Checks the route is a public page with
 * its own head (sitemap, served HTML), and the copy's own rules: framed as "next to", never as a
 * replacement, no prices, no other AI app named, every link to a real page, sources dated.
 */
import { existsSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { createSpaServer } from "../../scripts/serve-spa.mjs";
import ComparePage from "../lp/ComparePage";
import { CHECKED_ON, COMPARE_COPY, SOURCES } from "../lp/copy/compare";
import { headSpecFor } from "../lp/seo/pageHeads";
import { COMPARE_META, MIGRATE_META } from "../lp/seo/pageMeta";
import { LP_ROUTES, routeFor } from "../lp/seo/routes";
import { buildSitemapXml } from "../lp/seo/sitemap";

const everyString = (v: unknown): string[] =>
    typeof v === "string"
        ? [v]
        : Array.isArray(v)
          ? v.flatMap(everyString)
          : v && typeof v === "object"
            ? Object.values(v).flatMap(everyString)
            : [];

describe("/compare route and head", () => {
    it("is a public route with a language toggle, listed in the sitemap", () => {
        expect(LP_ROUTES).toContainEqual({ path: "/compare", langs: "toggle" });
        const xml = buildSitemapXml([]);
        expect(xml).toContain("/compare</loc>");
        expect(xml).toContain("/compare?lang=ja</loc>");
    });

    it.each(["en", "ja"] as const)("%s has its own title and description", (lang) => {
        const head = headSpecFor("/compare", lang);
        expect(head?.title).toBe(COMPARE_META[lang].title);
        expect(head?.description).toBe(COMPARE_META[lang].description);
        expect(head?.title).not.toBe(MIGRATE_META[lang].title);
        expect(COMPARE_META[lang].description.length).toBeLessThanOrEqual(160);
    });
});

describe("compare copy", () => {
    it.each(["en", "ja"] as const)("%s covers Slack, Notion and Jira, in that order", (lang) => {
        expect(COMPARE_COPY[lang].tools.map((t) => t.name)).toEqual(["Slack", "Notion", "Jira"]);
    });

    it("never frames Genos as a replacement or an alternative", () => {
        const forbidden =
            /alternative|replace|switch from|instead of|only Genos|instant|across organi[sz]ations|shared memory|代わりに|乗り換え|置き換え|即座|瞬時/i;
        for (const lang of ["en", "ja"] as const) {
            for (const s of everyString(COMPARE_COPY[lang])) expect(s, s).not.toMatch(forbidden);
            for (const s of Object.values(COMPARE_META[lang])) expect(s, s).not.toMatch(forbidden);
        }
    });

    it("names no price and no AI app other than Claude", () => {
        const forbidden = /[$¥€]\s?\d|\/month|per user|ChatGPT|OpenAI|Gemini|Cursor|Copilot|秘書/i;
        for (const lang of ["en", "ja"] as const) {
            for (const s of everyString(COMPARE_COPY[lang])) expect(s, s).not.toMatch(forbidden);
        }
    });

    it.each(["en", "ja"] as const)("%s links only to routes that exist", (lang) => {
        const c = COMPARE_COPY[lang];
        const text = everyString(c).join("\n");
        const paths = [
            ...[...text.matchAll(/\]\((\/[a-z-/]*)\)/g)].map((m) => m[1]),
            ...c.nextLinks.map((l) => l.to),
        ];
        expect(paths.length).toBeGreaterThan(2);
        for (const p of paths) expect(routeFor(p), p).toBeDefined();
    });

    it("dates its sources and links only to the vendors' own sites", () => {
        expect(CHECKED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const own =
            /^https:\/\/(slack\.com|docs\.slack\.dev|www\.notion\.com|developers\.notion\.com|www\.atlassian\.com|support\.atlassian\.com|linear\.app|claude\.com)\//;
        for (const s of SOURCES) expect(s.href, s.href).toMatch(own);
        for (const lang of ["en", "ja"] as const) {
            expect(COMPARE_COPY[lang].sourcesLead).toContain("{date}");
        }
    });
});

describe("ComparePage", () => {
    afterEach(() => {
        window.localStorage.clear();
        window.history.replaceState(null, "", "/");
    });

    it.each([
        ["/compare", "Genos next to Slack, Notion and Jira"],
        ["/compare?lang=ja", "Slack・Notion・Jira と並べて使う Genos"],
    ])("renders %s with its sections, the date, and no TODO marker", (url, heading) => {
        // The LP reads `?lang=` from the address bar (the app's locale resolver), not the router.
        window.localStorage.clear();
        window.history.replaceState(null, "", url);
        const { container, getByRole } = render(
            <MemoryRouter initialEntries={[url]}>
                <ComparePage />
            </MemoryRouter>
        );
        expect(getByRole("heading", { level: 1 }).textContent).toBe(heading);
        for (const id of ["together", "tools", "slack", "notion", "jira", "limits", "sources"]) {
            expect(container.querySelector(`#${id}`), id).not.toBeNull();
        }
        expect(container.textContent).not.toContain("TODO(copy)");
        expect(container.textContent).not.toContain("{date}");
        expect(container.textContent).toMatch(/2026/);
    });
});

const dist = resolve(__dirname, "../..", "dist");
const built = existsSync(resolve(dist, "_seo", "manifest.json"));

describe.skipIf(!built)("/compare on the production build", () => {
    it.each([
        ["/compare", "en"],
        ["/compare?lang=ja", "ja"],
    ] as const)("%s answers 200 with its own title", async (path, lang) => {
        const server = createSpaServer(dist);
        await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
        try {
            const port = (server.address() as AddressInfo).port;
            const res = await fetch(`http://127.0.0.1:${port}${path}`);
            expect(res.status).toBe(200);
            const html = await res.text();
            const title = COMPARE_META[lang].title.replace(/&/g, "&amp;");
            expect(html).toContain(`>${title}</title>`);
        } finally {
            server.close();
        }
    });
});
