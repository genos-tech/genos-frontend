/** What a reader that does not run JavaScript gets from the other public pages (MIP-3430). */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, expect, it } from "vitest";

import { pageBodies, type RenderedText } from "../../scripts/lpSeo";
import articles from "../lp/blog/articles.json";
import { BILLING_FAQ } from "../lp/copy/billingFaq";
import { COMPARE_COPY } from "../lp/copy/compare";
import { USE_CASES_COPY } from "../lp/copy/useCases";
import { SEGMENTS } from "../lp/segments";
import { manualTopicHeads } from "../lp/seo/manualHeads";
import { buildSeoPages } from "../lp/seo/pageHeads";
import { renderAll, unlistedRoutes } from "../lp/seo/prerender";
import en from "../manual/manual.en.json";
import ja from "../manual/manual.ja.json";

const root = resolve(__dirname, "../..");
const template = readFileSync(resolve(root, "index.html"), "utf8");

let rendered: RenderedText[];
beforeAll(async () => {
    rendered = await renderAll();
}, 120_000);

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
const page = (path: string, lang: "en" | "ja") =>
    parse(rendered.find((r) => r.path === path && r.lang === lang)!.body);
const text = (path: string, lang: "en" | "ja") => page(path, lang).body.textContent ?? "";

it("renders every public route, or names it as left out", () => {
    expect(unlistedRoutes()).toEqual([]);
});

it("renders every manual topic in both languages", () => {
    for (const topic of en.topics)
        expect(page(`/docs/${topic.id}`, "en").querySelector("h1")?.textContent).toBe(topic.title);
    for (const topic of ja.topics)
        expect(page(`/docs/${topic.id}`, "ja").querySelector("h1")?.textContent).toBe(topic.title);
});

it("gives each page one headline and more than a few words", () => {
    for (const r of rendered) {
        const doc = parse(r.body);
        expect([r.path, r.lang, doc.querySelectorAll("h1").length]).toEqual([r.path, r.lang, 1]);
        expect(doc.querySelector("main")!.textContent!.length).toBeGreaterThan(200);
    }
});

it("leaves out what a static copy cannot use", () => {
    for (const r of rendered) {
        const doc = parse(r.body);
        expect(doc.querySelectorAll("button, input, select, img, svg, video")).toHaveLength(0);
        expect(doc.querySelectorAll("[class], [style]")).toHaveLength(0);
        expect(r.body).not.toContain("TODO(copy)");
    }
});

it.each(["en", "ja"] as const)("holds the page's own words (%s)", (lang) => {
    expect(text("/for-teams", lang)).toContain(SEGMENTS.teams[lang].faq.items[0].a);
    expect(text("/use-cases", lang)).toContain(USE_CASES_COPY[lang].title);
    expect(text("/compare", lang)).toContain(COMPARE_COPY[lang].title);
});

it.each(["en", "ja"] as const)("serves the billing questions without the offer (%s)", (lang) => {
    const shown = text("/plans", lang);
    for (const item of BILLING_FAQ[lang].items) {
        // The first-month offer is the server's switch: a file must not promise it.
        if (item.firstMonth) expect(shown).not.toContain(item.q);
        else expect(shown).toContain(item.q);
    }
});

it("points a Japanese page at the Japanese addresses", () => {
    const hrefs = [...page("/use-cases", "ja").querySelectorAll("a")].map(
        (a) => a.getAttribute("href")!
    );
    expect(hrefs).toContain("/ja/plans");
    expect(hrefs).not.toContain("/plans");
    expect(
        [...page("/use-cases", "en").querySelectorAll("a")].map((a) => a.getAttribute("href"))
    ).toContain("/plans");
});

it("keeps the loading screen, with the text unpainted behind it", () => {
    const pages = buildSeoPages(
        template,
        articles as Parameters<typeof buildSeoPages>[1],
        { en: manualTopicHeads(en as Parameters<typeof manualTopicHeads>[0]) },
        pageBodies(root, rendered)
    );
    for (const [path, lang] of [
        ["/plans", "en"],
        ["/docs/tasks", "ja"],
    ] as const) {
        const doc = parse(pages.find((p) => p.path === path && p.lang === lang)!.html);
        expect(doc.querySelector("#root > #boot-splash")).not.toBeNull();
        expect(doc.querySelector("[data-page-static] h1")).not.toBeNull();
        expect(doc.querySelector("#root")!.innerHTML).toMatch(
            /\[data-page-static\]\{[^}]*visibility:hidden/
        );
    }
});
