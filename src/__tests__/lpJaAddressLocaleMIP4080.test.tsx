/**
 * MIP-4080: `/ja/<page>` is Japanese in all of its text, whatever the browser's language. The
 * pages that read the app's catalogs (plans, features, demo guide) took the language from the
 * store or the browser, so an English browser got a half-English page. The address now decides
 * the locale in one place (`resolveInitialLocale`), for public pages only.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getMessages } from "../i18n";
import { settings as enSettings } from "../i18n/locales/en/settings";
import { ja } from "../i18n/locales/ja";
import { LOCALE_STORAGE_KEY, resolveInitialLocale, resolveOwnLocale } from "../i18n/localeSource";
import { withSettings } from "../i18n/sections/settings";
import DemoPage from "../lp/DemoPage";
import FeaturesPage from "../lp/FeaturesPage";
import { LangPathRoutes } from "../lp/LangPathRoutes";
import PlansPage from "../lp/PlansPage";
import { fetchPublicBillingPlans, type BillingPlans } from "../services/billingApi";

vi.mock("../services/billingApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/billingApi")>()),
    fetchPublicBillingPlans: vi.fn(),
}));

const PLANS = {
    billing_enabled: false,
    tiers: (["free", "core", "pro", "max", "enterprise"] as const).map((tier) => ({
        tier,
        price: null,
        purchasable: false,
        contact_sales: tier === "enterprise",
        limits: {},
    })),
} as unknown as BillingPlans;

const JA_HERO = ja.settings!.planUsage!.plansHero!;

const at = (path: string) => window.history.replaceState({}, "", path);

const open = (path: string) => {
    at(path);
    return render(
        <MemoryRouter initialEntries={[path]}>
            <LangPathRoutes>
                <Route element={<PlansPage />} path="/plans" />
                <Route element={<FeaturesPage />} path="/features-guide" />
                <Route element={<DemoPage />} path="/demo-guide" />
            </LangPathRoutes>
        </MemoryRouter>
    );
};

const browser = (language: string) =>
    vi.spyOn(navigator, "language", "get").mockReturnValue(language);

const h1 = (name: string) => screen.findByRole("heading", { level: 1, name });

beforeEach(() => {
    localStorage.clear();
    vi.mocked(fetchPublicBillingPlans).mockResolvedValue(PLANS);
});
afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    at("/");
});

describe("the address decides the locale", () => {
    it.each(["/ja", "/ja/", "/ja/plans", "/JA/Plans", "/ja/docs/chat", "/ja/privacy"])(
        "%s is Japanese with an English browser and a stored French choice",
        (path) => {
            browser("en-US");
            localStorage.setItem(LOCALE_STORAGE_KEY, "fr");
            at(path);
            expect(resolveInitialLocale()).toBe("ja");
            // The person's own choice is read, never replaced.
            expect(resolveOwnLocale()).toBe("fr");
            expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("fr");
        }
    );

    it.each(["/workspace/tasks", "/signin", "/ja/signin", "/ja/workspace", "/plans", "/jam"])(
        "%s keeps the person's own language",
        (path) => {
            browser("en-US");
            localStorage.setItem(LOCALE_STORAGE_KEY, "fr");
            at(path);
            expect(resolveInitialLocale()).toBe("fr");
        }
    );
});

describe("public pages read from the app's catalogs", () => {
    it.each([
        ["/ja/plans", JA_HERO],
        ["/ja/features-guide", ja.featuresPage!.hero!.title!],
        ["/ja/demo-guide", ja.demoPage!.hero!.title!],
    ])("%s is Japanese with an English browser", async (path, title) => {
        browser("en-US");
        open(path);
        expect(await h1(title)).toBeInTheDocument();
        expect(withSettings(getMessages()).settings.planUsage.plansHero).toBe(
            ja.settings!.planUsage!.plansHero
        );
    });

    it("has the titles it looks for", () => {
        // An undefined title would match any heading, and the tests below would prove nothing.
        for (const title of [
            JA_HERO,
            ja.featuresPage!.hero!.title,
            ja.demoPage!.hero!.title,
            ja.settings!.planUsage!.matrixHeading,
            enSettings.planUsage.plansHero,
            enSettings.planUsage.matrixHeading,
        ]) {
            expect(title).toBeTruthy();
        }
    });

    it("has the whole plans table in Japanese for someone whose own choice is English", async () => {
        browser("en-US");
        localStorage.setItem(LOCALE_STORAGE_KEY, "en");
        open("/ja/plans");
        await screen.findByRole("table");
        expect(
            screen.getByRole("heading", { name: ja.settings!.planUsage!.matrixHeading! })
        ).toBeInTheDocument();
        expect(screen.queryByText(enSettings.planUsage.matrixHeading)).not.toBeInTheDocument();
        expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    });

    it("switches to English and back with the toggle", async () => {
        browser("en-US");
        open("/ja/plans");
        await h1(JA_HERO);
        fireEvent.click(screen.getAllByRole("button", { name: "EN" })[0]);
        expect(await h1(enSettings.planUsage.plansHero)).toBeInTheDocument();
        expect(window.location.pathname).toBe("/plans");
        fireEvent.click(screen.getAllByRole("button", { name: "日本語" })[0]);
        expect(await h1(JA_HERO)).toBeInTheDocument();
        expect(window.location.pathname).toBe("/ja/plans");
    });

    it("keeps /plans in English when English is the choice and the browser is Japanese", async () => {
        browser("ja-JP");
        localStorage.setItem(LOCALE_STORAGE_KEY, "en");
        open("/plans");
        expect(await h1(enSettings.planUsage.plansHero)).toBeInTheDocument();
    });
});
