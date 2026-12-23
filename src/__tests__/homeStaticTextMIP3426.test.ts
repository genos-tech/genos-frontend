/** What a reader that does not run JavaScript gets from the home page (MIP-3426). */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { pageBodies } from "../../scripts/lpSeo";
import articles from "../lp/blog/articles.json";
import { HOME_COPY } from "../lp/copy/home";
import { MCP_TOOL_FLOOR } from "../lp/mcpToolFloor";
import { mcpToolFloor } from "../lp/mcpTools";
import { injectBody } from "../lp/seo/injectHead";
import { buildSeoPages } from "../lp/seo/pageHeads";

const root = resolve(__dirname, "../..");
const template = readFileSync(resolve(root, "index.html"), "utf8");
const pages = buildSeoPages(
    template,
    articles as Parameters<typeof buildSeoPages>[1],
    {},
    pageBodies(root)
);
const doc = (path: string, lang: string) =>
    new DOMParser().parseFromString(
        pages.find((p) => p.path === path && p.lang === lang)!.html,
        "text/html"
    );

/** Copy strings the page does not show as text: keys, paths and picture captions. */
const strings = (value: unknown, key = ""): string[] => {
    if (["key", "kind", "to", "meta", "tasksCaption", "noteCaption"].includes(key)) return [];
    if (typeof value === "string") return [value];
    if (value && typeof value === "object")
        return Object.entries(value).flatMap(([k, v]) =>
            strings(v, Array.isArray(value) ? key : k)
        );
    return [];
};

describe.each([
    ["/", "en"],
    ["/", "ja"],
    ["/home", "en"],
] as const)("the served HTML of %s (%s)", (path, lang) => {
    const t = HOME_COPY[lang];
    const page = doc(path, lang);
    const text = page.querySelector("[data-page-static]")?.textContent ?? "";

    it("holds the headline, the steps, every question with its answer, and the plans", () => {
        expect(page.querySelectorAll("h1")).toHaveLength(1);
        expect(page.querySelector("h1")?.textContent).toBe(t.hero.title);
        for (const s of t.how.steps) expect(text).toContain(s.body);
        for (const item of t.questions.items) {
            expect(text).toContain(item.q);
            expect(text).toContain(item.a);
        }
        expect(text).toContain(t.plans.body);
    });

    it("says what is planned or coming, and fills in the tool count", () => {
        const planned = t.works.agents.find((a) => a.coming)!;
        expect(text).toContain(`${planned.name}: ${planned.state}`);
        for (const s of t.secretary.points.filter((x) => x.coming))
            expect(text).toMatch(
                new RegExp(`${s.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\([^)]*${t.coming}`)
            );
        expect(text).not.toContain("{tools}");
    });

    it("has no words that are not in the page's own copy", () => {
        const known = strings(t)
            .join("\n")
            .replace("{tools}", text.match(/\d+(?= tools|以上)/)?.[0] ?? "{tools}");
        for (const li of page.querySelectorAll("[data-page-static] :is(h1,h2,h3)"))
            expect(known).toContain(li.textContent);
    });

    it("keeps the loading screen, with the text unpainted behind it", () => {
        expect(page.querySelector("#root > #boot-splash")).not.toBeNull();
        const html = page.querySelector("#root")!.innerHTML;
        expect(html).toMatch(/\[data-page-static\]\{[^}]*visibility:hidden/);
        expect(html).toMatch(/<noscript>.*#boot-splash\{display:none\}.*visibility:visible/s);
    });
});

it("names the same tool count as the page", () => {
    expect(MCP_TOOL_FLOOR).toBe(mcpToolFloor());
});

it("fails the build when there is no splash to stay behind", () => {
    const bare = '<html><head></head><body><div id="root"></div></body></html>';
    expect(() => injectBody(bare, "x", undefined, { behindSplash: true })).toThrow(/boot splash/);
});
