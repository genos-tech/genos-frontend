/**
 * MIP-3550: a refused Google or GitHub sign-in names every way that works. The API sends the way
 * the account was made as `primary`, as before, and the other providers as `also`.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "../context/authState";
import { AppReturnPage } from "../features/admin/components/AppReturnPage";
import { OAuthSuccessHandler } from "../features/admin/components/OAuthSuccessHandler";
import { signInInstead } from "../features/admin/services/signInWays";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";

vi.mock("../context/authState", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../context/authState")>()),
    useAuth: vi.fn(),
}));

const renderWeb = (search: string) => {
    window.history.replaceState({}, "", `/oauth/success${search}`);
    render(
        <CssVarsProvider>
            <MemoryRouter initialEntries={["/oauth/success"]}>
                <OAuthSuccessHandler />
            </MemoryRouter>
        </CssVarsProvider>
    );
};

const renderApp = (search: string) =>
    render(
        <CssVarsProvider>
            <MemoryRouter initialEntries={[`/oauth/app${search}`]}>
                <AppReturnPage />
            </MemoryRouter>
        </CssVarsProvider>
    );

const PAGES = [
    ["the web sign-in", renderWeb],
    ["the app's browser page", renderApp],
] as const;

const alertText = async () => (await screen.findByRole("alert")).textContent ?? "";
const REST = "instead, or pick a different account on the provider’s screen.";

describe.each(PAGES)("MIP-3550: %s", (_name, renderAt) => {
    beforeEach(() => {
        sessionStorage.clear();
        (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ setAccessToken: vi.fn() });
    });

    it.each([
        ["primary=email", "Sign in with your email and password"],
        ["primary=email&also=google", "Sign in with Google or your email and password"],
        ["primary=google&also=github", "Sign in with Google or GitHub"],
        [
            "primary=email&also=google%2Cgithub",
            "Sign in with Google, GitHub, or your email and password",
        ],
        // The first way is not said twice.
        ["primary=google&also=google", "Sign in with Google"],
        // Only the two providers can be added, whatever a crafted link says.
        ["primary=google&also=email%2Cfallback%2Cconstructor%2Cevil", "Sign in with Google"],
        ["primary=email&also=", "Sign in with your email and password"],
    ])("?%s", async (query, sentence) => {
        renderAt(`?error=email_in_use&${query}`);
        expect(await alertText()).toBe(
            `An account already exists for this email address. ${sentence} ${REST}`
        );
    });

    it("adds no way to a refusal that another method does not fix", async () => {
        renderAt("?error=mfa_password_only&primary=email&also=google");
        expect(await alertText()).not.toMatch(/Google/);
    });
});

describe("MIP-3550: a refusal whose first way is unknown", () => {
    beforeEach(() => {
        sessionStorage.clear();
        (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ setAccessToken: vi.fn() });
    });

    it("keeps the web sign-in's general words", async () => {
        renderWeb("?error=email_in_use&primary=passkey&also=google");
        expect(await alertText()).toContain(
            "Sign in with the method you originally signed up with instead"
        );
    });

    it("adds nothing on the app's page", async () => {
        renderApp("?error=email_in_use&primary=passkey&also=google");
        expect(await alertText()).toBe("An account already exists for this email address.");
    });
});

describe("MIP-3550: every language has a sentence for one, two and three ways", () => {
    const CATALOGS = { en, ja, zh, es, fr, hi, ar } as const;

    it.each(Object.keys(CATALOGS) as Array<keyof typeof CATALOGS>)("%s", (locale) => {
        const own = CATALOGS[locale].admin?.auth?.oauth;
        const copy = own as typeof en.admin.auth.oauth;
        for (const key of ["useAnotherMethod", "useOneOfTwo", "useOneOfThree"] as const) {
            // Read from the catalog itself: the loader would fill a gap with English.
            expect(own?.[key], key).toBeTruthy();
            if (locale !== "en") expect(own?.[key], key).not.toBe(en.admin.auth.oauth[key]);
        }
        const sentences = [
            signInInstead(copy, "email", null),
            signInInstead(copy, "email", "google"),
            signInInstead(copy, "email", "google,github"),
        ];
        const names = [copy.methods.email, copy.methods.google, copy.methods.github];
        const named = sentences.map((s) => names.filter((n) => s?.includes(n)).length);
        expect(named).toEqual([1, 2, 3]);
        for (const sentence of sentences) expect(sentence).not.toMatch(/[{}]/);
    });

    it("leaves no space between two Japanese or Chinese characters", () => {
        const say = (catalog: unknown, also: string | null) =>
            signInInstead(catalog as typeof en.admin.auth.oauth, "email", also);
        expect(say(ja.admin?.auth?.oauth, "google")).toBe(
            "代わりに Google またはあなたのメールアドレスとパスワードでサインインするか、プロバイダーの画面で別のアカウントを選択してください。"
        );
        expect(say(zh.admin?.auth?.oauth, "google")).toBe(
            "请改用 Google 或你的邮箱和密码登录，也可以在提供商的屏幕上选择其他账号。"
        );
        expect(say(zh.admin?.auth?.oauth, null)).toBe(
            "请改用你的邮箱和密码登录，或在提供商的屏幕上选择其他账号。"
        );
    });
});
