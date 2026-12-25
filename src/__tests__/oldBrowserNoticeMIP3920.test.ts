/** A browser below the minimum is told what to do in place of the loading dots (MIP-3920). */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Linter } from "eslint";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ACCESSIBILITY_COPY } from "../lp/copy/accessibility";
import { injectBody } from "../lp/seo/injectHead";

const html = readFileSync(resolve(__dirname, "../../index.html"), "utf8");
const guard = /<script data-boot-guard>([\s\S]*?)<\/script>/.exec(html)![1];

/** An engine without lookbehind in regular expressions (Safari below 16.4). */
const NoLookbehind = (source: string) => {
    if (source.includes("(?<")) throw new SyntaxError("invalid group specifier name");
    return new RegExp(source);
};
const scripts = (importMaps: boolean) =>
    Object.assign(function () {}, {
        supports: (type: string) => type !== "importmap" || importMaps,
    });

const openPage = ({
    lookbehind = true,
    element = scripts(true) as unknown,
    language = "en-US",
    pathname = "/",
    search = "",
    userAgent = "Mozilla/5.0 (iPhone) Version/16.0 Safari/604.1",
    page = html,
    parsing = false,
} = {}) => {
    const doc = new DOMParser().parseFromString(page, "text/html");
    let ready = parsing ? "loading" : "complete";
    Object.defineProperty(doc, "readyState", { get: () => ready });
    const win = new EventTarget();
    const reload = vi.fn();
    const location = {
        reload,
        search,
        pathname,
        origin: "https://genosai.dev",
        href: `https://genosai.dev${pathname}`,
    };
    new Function(
        "window",
        "document",
        "location",
        "sessionStorage",
        "navigator",
        "RegExp",
        "HTMLScriptElement",
        guard
    )(
        win,
        doc,
        location,
        window.sessionStorage,
        { onLine: true, language, userAgent },
        lookbehind ? RegExp : NoLookbehind,
        element
    );
    return {
        doc,
        win,
        reload,
        parsed: () => {
            ready = "complete";
            doc.dispatchEvent(new Event("DOMContentLoaded"));
        },
        splash: () => doc.getElementById("boot-splash")!,
        words: () => [...doc.querySelectorAll("#boot-splash p")].map((p) => p.textContent),
        dots: () => doc.querySelectorAll("#boot-splash span").length,
    };
};

const EN = [
    "Your browser is too old for Genos",
    "Update your browser or device, then open this page again. Genos needs Safari or iOS 16.4 or later.",
];

beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    window.localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("a browser that cannot run the app", () => {
    it.each([
        ["without lookbehind", { lookbehind: false }],
        ["without import maps", { element: scripts(false) }],
    ])("%s shows the words in place of the dots", (_name, options) => {
        const page = openPage(options);
        expect(page.words()).toEqual(EN);
        expect(page.dots()).toBe(0);
        expect(page.splash().getAttribute("role")).toBe("alert");
        expect(page.doc.querySelector("#boot-splash button")).toBeNull();
    });

    it("waits for the splash when the script runs before it is parsed", () => {
        const page = openPage({ lookbehind: false, parsing: true });
        expect(page.words()).toEqual([]);
        page.parsed();
        expect(page.words()).toEqual(EN);
    });

    it("does not reload or swap the words when a file then fails to load", () => {
        const page = openPage({ lookbehind: false });
        const el = page.doc.createElement("script");
        el.setAttribute("src", "/assets/index-abc.js");
        const event = new Event("error");
        Object.defineProperty(event, "target", { value: el });
        page.win.dispatchEvent(event);
        page.win.dispatchEvent(new Event("vite:preloadError"));
        vi.runAllTimers();
        expect(page.reload).not.toHaveBeenCalled();
        expect(page.words()).toEqual(EN);
    });

    it.each([
        [{ language: "ja-JP" }, "ja"],
        [{ language: "fr-FR" }, "fr"],
        [{ language: "es-ES" }, "es"],
        [{ language: "zh-CN" }, "zh"],
        [{ language: "hi-IN" }, "hi"],
        [{ language: "ar-EG" }, "ar"],
        [{ search: "?lang=ja" }, "ja"],
        [{ pathname: "/ja/plans" }, "ja"],
        [{ pathname: "/ja" }, "ja"],
        [{ pathname: "/jade" }, "en"],
    ])("speaks the page's language: %o", (options, lang) => {
        const page = openPage({ lookbehind: false, ...options });
        expect(page.splash().getAttribute("lang")).toBe(lang);
        expect(page.splash().getAttribute("dir")).toBe(lang === "ar" ? "rtl" : "ltr");
        expect(page.words()).toHaveLength(2);
        expect(page.words()[1]).toContain("16.4");
    });

    it("keeps a public page's own text in the page", () => {
        const page = openPage({
            lookbehind: false,
            page: injectBody(html, "<h1>Plans</h1>", undefined, { behindSplash: true }),
        });
        expect(page.words()).toEqual(EN);
        expect(page.doc.querySelector("[data-page-static] h1")?.textContent).toBe("Plans");
    });
});

describe("no words about the browser", () => {
    it.each([
        ["a supported browser", {}],
        ["a browser that cannot say what script types it reads", { element: function () {} }],
        [
            "a search crawler",
            {
                lookbehind: false,
                userAgent:
                    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
            },
        ],
    ])("for %s, however long the files take", (_name, options) => {
        const page = openPage(options);
        vi.advanceTimersByTime(10 * 60_000);
        expect(page.words()).toEqual([]);
        expect(page.dots()).toBe(3);
    });
});

describe("the script itself", () => {
    it("is read by old engines (ES5)", () => {
        const found = new Linter().verify(guard, {
            languageOptions: { ecmaVersion: 5, sourceType: "script" },
        });
        expect(found).toEqual([]);
    });
});

describe("the accessibility page", () => {
    it.each(["en", "ja"] as const)("names the minimum in %s", (lang) => {
        expect(ACCESSIBILITY_COPY[lang].sections.browsers.body.join(" ")).toContain("16.4");
    });
});
