/**
 * /integrations (MIP-1253): the copy's own rules, checked where a test can check them. Every link
 * goes to a page or anchor that exists, ChatGPT is only ever "planned", the page is in the route
 * manifest with its own title, and it answers 200 with that title (no JavaScript needed).
 */
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { INTEGRATIONS_COPY } from "../lp/copy/integrations";
import IntegrationsPage from "../lp/IntegrationsPage";
import { buildSeoPages, headSpecFor } from "../lp/seo/pageHeads";
import { INTEGRATIONS_META } from "../lp/seo/pageMeta";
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

const IDS = ["claude", "chatgpt", "github", "google-calendar", "api", "webhooks", "mcp"];

describe("integrations route", () => {
    it("is in the route manifest, the sitemap and has its own head", () => {
        expect(LP_ROUTES.map((r) => r.path)).toContain("/integrations");
        expect(routeFor("/integrations")?.langs).toBe("toggle");
        const sitemap = buildSitemapXml([]);
        expect(sitemap).toContain("/integrations</loc>");
        expect(sitemap).toContain("/integrations?lang=ja</loc>");
        for (const lang of ["en", "ja"] as const) {
            const spec = headSpecFor("/integrations", lang);
            expect(spec?.title).toBe(INTEGRATIONS_META[lang].title);
            expect(spec?.title).not.toBe("Genos");
        }
    });

    it("is written as a static page with its own title, so a crawler gets 200 and that title", () => {
        const template =
            '<!doctype html><html lang="en"><head><title>Genos</title></head><body><div id="root"></div></body></html>';
        const pages = buildSeoPages(template, []);
        for (const [lang, file] of [
            ["en", "/integrations"],
            ["ja", "/integrations"],
        ] as const) {
            const p = pages.find((x) => x.path === file && x.lang === lang);
            expect(p, `${file} ${lang}`).toBeDefined();
            expect(p!.html).toContain(`>${INTEGRATIONS_META[lang].title}</title>`);
        }
    });
});

describe("integrations copy", () => {
    it.each(["en", "ja"] as const)("%s lists the same seven integrations in order", (lang) => {
        expect(INTEGRATIONS_COPY[lang].items.map((i) => i.id)).toEqual(IDS);
    });

    it.each(["en", "ja"] as const)("%s keeps ChatGPT planned and nothing else planned", (lang) => {
        for (const i of INTEGRATIONS_COPY[lang].items) {
            expect(i.status, i.id).toBe(i.id === "chatgpt" ? "planned" : "live");
        }
        const chatgpt = INTEGRATIONS_COPY[lang].items.find((i) => i.id === "chatgpt")!;
        expect(chatgpt.steps).toBeUndefined();
    });

    it.each(["en", "ja"] as const)("%s links only to real routes", (lang) => {
        const text = everyString(INTEGRATIONS_COPY[lang]).join("\n");
        for (const m of text.matchAll(/\]\((\/[a-z-/]+)(?:#[a-z-]+)?\)/g)) {
            expect(routeFor(m[1]), m[1]).toBeDefined();
        }
        for (const item of INTEGRATIONS_COPY[lang].items) {
            for (const l of item.links) expect(routeFor(l.to.split("#")[0]), l.to).toBeDefined();
        }
    });

    it("makes no claim about Slack, Notion or Jira beyond import from files", () => {
        for (const lang of ["en", "ja"] as const) {
            const c = INTEGRATIONS_COPY[lang];
            const mentions = everyString(c.items).join("\n");
            expect(mentions).not.toMatch(/Slack|Notion|Jira|Asana/);
            expect(c.importBody).toContain("/migrate");
        }
    });
});

describe("IntegrationsPage", () => {
    it("renders every entry with a status, the live addresses, and hides TODO(copy)", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/integrations"]}>
                <IntegrationsPage />
            </MemoryRouter>
        );
        for (const id of IDS) {
            expect(container.querySelector(`section#${id}`), id).not.toBeNull();
        }
        expect(container.querySelectorAll(".lp-badge").length).toBe(IDS.length);
        expect(container.querySelectorAll(".lp-badge--coming").length).toBe(1);
        expect(container.textContent).not.toContain("TODO(copy)");
        expect(container.textContent).not.toContain("{mcp");
        expect(container.textContent).toContain("/api/public/v1/mcp/core");
        expect(container.textContent).toContain("/api/public/v1/mcp?team_id=");
    });
});
