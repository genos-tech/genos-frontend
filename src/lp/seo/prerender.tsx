/**
 * The text of the other public pages as plain HTML, for readers without JavaScript (MIP-3430).
 *
 * Each page is rendered from its own component, so the served words are the ones a visitor sees
 * and there is no second copy to keep true. Effects do not run here, so nothing that the page
 * asks a server for (the plans table, offers) is written into the file. The one exception is the
 * price line of /plans, written from prices the build hands in (priceLine.ts).
 *
 * Imported by the build (scripts/render-page-text.mjs) and tests only, never by the app
 * (`react-dom/server`). It needs a `window`: the build sets up a jsdom one.
 */
import { createElement as h, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { loadLocale } from "../../i18n/localeLoaders";
import { LOCALE_STORAGE_KEY } from "../../i18n/localeSource";
import AboutPage from "../AboutPage";
import AccessibilityPage from "../AccessibilityPage";
import ChangelogPage from "../ChangelogPage";
import ComparePage from "../ComparePage";
import ContactPage from "../ContactPage";
import DemoPage from "../DemoPage";
import DevelopersPage from "../DevelopersPage";
import DocsPage from "../DocsPage";
import DownloadPage from "../DownloadPage";
import FeaturesPage from "../FeaturesPage";
import IntegrationsPage from "../IntegrationsPage";
import { pathInLang } from "../lpLang";
import { loadManual } from "../manual/loadManual";
import MigratePage from "../MigratePage";
import PlansPage from "../PlansPage";
import QuickStartPage from "../QuickStartPage";
import SecurityPage from "../SecurityPage";
import SegmentLandingPage from "../SegmentLandingPage";
import SupportPage from "../SupportPage";
import UseCasesPage from "../UseCasesPage";
import type { SeoLang } from "./head";
import { manualTopicHeads, manualTopicPaths } from "./manualHeads";
import { priceLine, type PlanPrices } from "./priceLine";
import { LP_ROUTES, routeFor } from "./routes";

/** The fixed routes this file renders, each with the element `main.tsx` shows there. */
const PAGES: Record<string, ReactElement> = {
    "/for-research": h(SegmentLandingPage, { segment: "research" }),
    "/for-teams": h(SegmentLandingPage, { segment: "teams" }),
    "/for-projects": h(SegmentLandingPage, { segment: "projects" }),
    "/for-students": h(SegmentLandingPage, { segment: "students" }),
    "/features-guide": h(FeaturesPage),
    "/demo-guide": h(DemoPage),
    "/plans": h(PlansPage),
    "/download": h(DownloadPage),
    "/developers": h(DevelopersPage),
    "/contact": h(ContactPage),
    "/support": h(SupportPage),
    "/migrate": h(MigratePage),
    "/integrations": h(IntegrationsPage),
    "/use-cases": h(UseCasesPage),
    "/compare": h(ComparePage),
    "/about": h(AboutPage),
    "/docs": h(DocsPage),
    "/docs/quick-start": h(QuickStartPage),
    "/security": h(SecurityPage),
    "/accessibility": h(AccessibilityPage),
    "/changelog": h(ChangelogPage),
};

/**
 * Public routes this file does not render: the home page (`homeBody.ts`), the blog
 * (`blogBody.ts`) and the legal pages. A route in neither list fails a test.
 */
export const NOT_RENDERED: readonly string[] = [
    "/",
    "/home",
    "/blog",
    "/privacy",
    "/subprocessors",
    "/cookies",
    "/legal",
    "/terms",
    "/community-rules",
];

/** What a static copy cannot use: controls, pictures, decoration and second copies of a list. */
const DROP = [
    "img",
    "picture",
    "video",
    "audio",
    "source",
    "svg",
    "canvas",
    "iframe",
    "button",
    "input",
    "select",
    "textarea",
    "label",
    "script",
    "style",
    "[aria-hidden='true']",
    "[role='status']",
    "[role='tablist']",
    ".lp-docs-nav--fold",
    ".lp-docs-search",
    ".lp-only-narrow-inline",
].join(",");

const KEEP_ATTRS = new Set(["href", "lang", "id", "scope", "colspan", "rowspan", "datetime"]);

/** `/plans` in a Japanese page is `/ja/plans`; anchors, query strings and other sites are kept. */
const hrefInLang = (href: string, lang: SeoLang): string => {
    const m = /^(\/[^?#]*)([?#].*)?$/.exec(href);
    return lang === "ja" && m ? pathInLang(m[1], "ja") + (m[2] ?? "") : href;
};

const clean = (part: Element, lang: SeoLang): string => {
    part.querySelectorAll(DROP).forEach((el) => el.remove());
    part.querySelectorAll("*").forEach((el) => {
        for (const { name } of [...el.attributes]) {
            if (!KEEP_ATTRS.has(name)) el.removeAttribute(name);
        }
        const href = el.getAttribute("href");
        if (href) el.setAttribute("href", hrefInLang(href, lang));
    });
    return part.innerHTML;
};

/** The manual's topic pages, `/docs/<topic>`. */
const topicPaths = async (): Promise<string[]> => {
    const { manual } = await loadManual("en");
    return manualTopicPaths({ en: manualTopicHeads(manual) });
};

/** Every path this file renders. */
export const renderedPaths = async (): Promise<string[]> => [
    ...Object.keys(PAGES),
    ...(await topicPaths()),
];

/**
 * The static text of one page in one language: its `<main>` and its footer's links.
 * Undefined for a path this file does not render.
 */
export const renderPage = async (
    path: string,
    lang: SeoLang,
    prices?: PlanPrices | null
): Promise<string | undefined> => {
    const topic = !PAGES[path] && routeFor(path) && /^\/docs\/[a-z0-9-]+$/.test(path);
    const element = topic ? h(DocsPage) : PAGES[path];
    if (!element) return undefined;

    // The pages choose their language from the address and the stored choice.
    window.localStorage.setItem(LOCALE_STORAGE_KEY, lang);
    window.history.replaceState(null, "", pathInLang(path, lang));
    // Both load on demand in the app; here they must be there before the one render.
    await Promise.all([loadLocale(lang), loadManual(lang)]);

    const markup = renderToStaticMarkup(
        h(
            MemoryRouter,
            { initialEntries: [path] },
            h(Routes, null, h(Route, { path: topic ? "/docs/:topic" : path, element }))
        )
    );
    const doc = new window.DOMParser().parseFromString(markup, "text/html");
    const main = doc.querySelector("main");
    const footer = doc.querySelector("footer");
    if (!main || !footer) throw new Error(`prerender: ${path} has no <main> or <footer>`);
    const price = path === "/plans" ? priceLine(prices, lang) : null;
    if (price) {
        // Under the lead. The page draws its own prices after it has asked the server.
        const line = doc.createElement("p");
        line.textContent = price;
        main.querySelector("h1")?.parentElement?.appendChild(line);
    }
    return `<main lang="${lang}">${clean(main, lang)}</main><footer lang="${lang}">${clean(footer, lang)}</footer>`;
};

export interface RenderedPage {
    path: string;
    lang: SeoLang;
    body: string;
}

/** Every rendered page in every language it has. */
export const renderAll = async (prices?: PlanPrices | null): Promise<RenderedPage[]> => {
    const out: RenderedPage[] = [];
    // One at a time: the language is set on the shared window.
    for (const path of await renderedPaths()) {
        const langs: SeoLang[] = routeFor(path)?.langs === "toggle" ? ["en", "ja"] : ["en"];
        for (const lang of langs) {
            const body = await renderPage(path, lang, prices);
            if (body) out.push({ path, lang, body });
        }
    }
    return out;
};

/** Every fixed public route that is neither rendered nor named above. Should be empty. */
export const unlistedRoutes = (): string[] =>
    LP_ROUTES.map((r) => r.path).filter((p) => !PAGES[p] && !NOT_RENDERED.includes(p));
