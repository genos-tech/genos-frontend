/** What a reader that does not run JavaScript gets from the other public pages (MIP-3430). */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, expect, it } from "vitest";

import { pageBodies, type RenderedText } from "../../scripts/lpSeo";
import { fetchPlanPrices } from "../../scripts/plan-prices.mjs";
import articles from "../lp/blog/articles.json";
import { BILLING_FAQ } from "../lp/copy/billingFaq";
import { COMPARE_COPY } from "../lp/copy/compare";
import { USE_CASES_COPY } from "../lp/copy/useCases";
import { SEGMENTS } from "../lp/segments";
import { manualTopicHeads } from "../lp/seo/manualHeads";
import { buildSeoPages } from "../lp/seo/pageHeads";
import { renderAll, renderPage, unlistedRoutes } from "../lp/seo/prerender";
import { priceLine, type PlanPrices } from "../lp/seo/priceLine";
import en from "../manual/manual.en.json";
import ja from "../manual/manual.ja.json";
import type { BillingPlans } from "../services/billingApi";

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

const monthly = (currency: string, amounts: number[]) =>
    ({
        billing_enabled: true,
        first_month_offer: true,
        currency,
        tiers: ["free", "core", "pro", "max"]
            .map((tier, i) => ({
                tier,
                price: { amount: [0, ...amounts][i], currency, interval: "month" },
            }))
            .concat({ tier: "enterprise", price: null as never }),
    }) as unknown as BillingPlans;
const PRICES: PlanPrices = {
    usd: monthly("usd", [1000, 2000, 4000]),
    jpy: monthly("jpy", [1200, 2500, 4900]),
};
const priced = async (path: string, lang: "en" | "ja") =>
    parse((await renderPage(path, lang, PRICES))!).body.textContent ?? "";

it("writes the price line of /plans, dollars first in English", async () => {
    const shown = await priced("/plans", "en");
    expect(shown).toMatch(
        /Price per person per month in US dollars: Core \$10\.00, Pro \$20\.00, Max \$40\.00\. In yen, tax included: Core [¥￥]1,200, Pro [¥￥]2,500, Max [¥￥]4,900\./
    );
});

it("writes the price line of /plans, yen first in Japanese", async () => {
    const shown = await priced("/plans", "ja");
    expect(shown).toMatch(
        /1人あたりの月額（日本円・税込）: Core [¥￥]1,200、Pro [¥￥]2,500、Max [¥￥]4,900。米ドルの場合: Core \$10\.00/
    );
});

it("adds no price anywhere else, none without prices, and never the offer", async () => {
    expect(await priced("/developers", "en")).not.toContain("per person per month");
    expect(text("/plans", "en")).not.toContain("per person per month");
    const shown = await priced("/plans", "en");
    for (const item of BILLING_FAQ.en.items.filter((i) => i.firstMonth))
        expect(shown).not.toContain(item.q);
});

it("leaves the line out when a price is missing or not what was asked for", () => {
    const off = { ...PRICES.usd, billing_enabled: false };
    const noMax = { ...PRICES.usd, tiers: PRICES.usd.tiers.filter((t) => t.tier !== "max") };
    const yearly = {
        ...PRICES.usd,
        tiers: PRICES.usd.tiers.map((t) => ({
            ...t,
            price: t.price && { ...t.price, interval: "year" },
        })),
    };
    expect(priceLine(null, "en")).toBeNull();
    for (const usd of [off, noMax, yearly]) expect(priceLine({ ...PRICES, usd }, "en")).toBeNull();
    // A server with no yen price ids answers in dollars.
    expect(priceLine({ ...PRICES, jpy: PRICES.usd }, "ja")).toBeNull();
});

it("gives no line, and no error, for a reply of an unexpected shape", () => {
    const odd: unknown[] = [
        {},
        { billing_enabled: true, tiers: {} },
        { billing_enabled: true, tiers: [null] },
        {
            billing_enabled: true,
            tiers: [{ tier: "core", price: { amount: 1, interval: "month" } }],
        },
        "not a plan list",
        null,
    ];
    for (const usd of odd)
        expect(priceLine({ ...PRICES, usd: usd as BillingPlans }, "en")).toBeNull();
});

it("reads both currencies, and gives up without throwing", async () => {
    const asked: string[] = [];
    const ok = (async (url: string, init: RequestInit) => {
        asked.push(`${url} ${new Headers(init.headers).get("User-Agent")}`);
        return new Response(JSON.stringify(url.endsWith("jpy") ? PRICES.jpy : PRICES.usd));
    }) as unknown as typeof fetch;
    const read = await fetchPlanPrices("https://api.example.test/api/v2/", { fetchImpl: ok });
    expect(read.prices).toEqual(PRICES);
    expect(asked.sort()).toEqual([
        "https://api.example.test/api/v2/billing/plans/?currency=jpy genos-frontend-build/1.0",
        "https://api.example.test/api/v2/billing/plans/?currency=usd genos-frontend-build/1.0",
    ]);

    const base = "https://api.example.test/api/v2";
    const refused = (async () => new Response("no", { status: 403 })) as unknown as typeof fetch;
    const silent = ((_url: string, init: RequestInit) =>
        new Promise((_ok, no) =>
            init.signal!.addEventListener("abort", () => no(new Error("timed out")))
        )) as unknown as typeof fetch;
    expect((await fetchPlanPrices(base, { fetchImpl: refused })).why).toBe("HTTP 403");
    expect((await fetchPlanPrices(base, { fetchImpl: silent, timeoutMs: 20 })).prices).toBeNull();
    expect((await fetchPlanPrices(undefined, { fetchImpl: ok })).prices).toBeNull();
});
