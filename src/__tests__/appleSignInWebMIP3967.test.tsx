/**
 * MIP-3967: a Sign in with Apple button on the web. It is there only while the server says so, it
 * signs in and never signs up, and the refusal of an Apple identity without an account says so.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "../context/authState";
import { AppReturnPage } from "../features/admin/components/AppReturnPage";
import { OAuthSuccessHandler } from "../features/admin/components/OAuthSuccessHandler";
import { SignInForm } from "../features/admin/components/SignInForm";
import { SignUpForm } from "../features/admin/components/SignUpForm";
import { fetchAppleSignIn } from "../features/admin/services/signInProviders";
import { signInInstead } from "../features/admin/services/signInWays";
import {
    peekRememberedOAuthProvider,
    rememberOAuthProvider,
} from "../features/integrations/oauthProvider";
import { oauthLoginUrl, redirectToOAuthLogin } from "../features/integrations/services/oauth";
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
vi.mock("../features/integrations/services/oauth", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/integrations/services/oauth")>()),
    redirectToOAuthLogin: vi.fn(),
}));

const label = en.admin.auth.signIn.continueWithApple;
const appleButton = () => screen.queryByRole("button", { name: label });

const page = (node: React.ReactNode, at = "/signin") =>
    render(
        <CssVarsProvider>
            <MemoryRouter initialEntries={[at]}>{node}</MemoryRouter>
        </CssVarsProvider>
    );

const server = (answer: unknown) =>
    vi.spyOn(axios, "get").mockImplementation(async (url: string) => {
        if (url.endsWith("/user/signin/providers/")) return { data: answer };
        throw new Error(`unexpected ${url}`);
    });

describe("MIP-3967: the Apple button", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.clearAllMocks();
        localStorage.clear();
        sessionStorage.clear();
        vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/api/v2");
        (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ setAccessToken: vi.fn() });
    });

    it("is on the sign-in page when the server offers it", async () => {
        const get = server({ apple: true });
        page(<SignInForm />);
        const button = await screen.findByRole("button", { name: label });
        expect(get).toHaveBeenCalled();
        rememberOAuthProvider("google");
        fireEvent.click(button);
        expect(redirectToOAuthLogin).toHaveBeenCalledWith("apple");
        // Nothing to carry to the sign-up page: Apple signs nobody up.
        expect(peekRememberedOAuthProvider()).toBeNull();
    });

    it.each([[{ apple: false }], [{}], [{ apple: "true" }], [""]])(
        "is not there when the server says %j",
        async (answer) => {
            const get = server(answer);
            page(<SignInForm />);
            await waitFor(() => expect(get).toHaveBeenCalled());
            expect(appleButton()).toBeNull();
        }
    );

    it("is not there for a server that cannot be asked", async () => {
        const get = vi.spyOn(axios, "get").mockRejectedValue(new Error("404"));
        page(<SignInForm />);
        await waitFor(() => expect(get).toHaveBeenCalled());
        expect(appleButton()).toBeNull();
        await expect(fetchAppleSignIn()).resolves.toBe(false);
    });

    it("is shown before the server answers next time, and goes when the server switches it off", async () => {
        localStorage.setItem("genosAppleSignIn", "1");
        let answer = (_: unknown) => {};
        vi.spyOn(axios, "get").mockReturnValue(new Promise((resolve) => (answer = resolve)));
        page(<SignInForm />);
        await screen.findByRole("button", { name: label });
        answer({ data: { apple: false } });
        await waitFor(() => expect(appleButton()).toBeNull());
        expect(localStorage.getItem("genosAppleSignIn")).toBeNull();
    });

    it("is not on the sign-up page", () => {
        localStorage.setItem("genosAppleSignIn", "1");
        server({ apple: true });
        page(<SignUpForm />, "/signup");
        expect(appleButton()).toBeNull();
    });

    it("starts the server's Apple sign-in", () => {
        expect(oauthLoginUrl("apple")).toContain("/oauth/apple/initiate/?intent=login");
        expect(oauthLoginUrl("apple")).not.toContain("accepted_terms");
    });
});

describe("MIP-3967: what a refused sign-in says", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        sessionStorage.clear();
        (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ setAccessToken: vi.fn() });
    });

    const alertText = async () => (await screen.findByRole("alert")).textContent ?? "";

    it("names no account for this Apple identity, on the web", async () => {
        window.history.replaceState({}, "", "/oauth/success?error=no_account");
        page(<OAuthSuccessHandler />, "/oauth/success");
        expect(await alertText()).toBe(en.admin.auth.oauth.failureReasons.no_account);
    });

    it("says the same on the page of the desktop app's browser", async () => {
        page(<AppReturnPage />, "/oauth/app?error=no_account");
        expect(await alertText()).toBe(en.admin.auth.oauth.failureReasons.no_account);
    });

    it("sends an Apple account to Apple", () => {
        expect(signInInstead(en.admin.auth.oauth, "apple", null)).toContain(
            "Sign in with Apple instead"
        );
        // Apple is never an added way: it is not joined to another account.
        expect(signInInstead(en.admin.auth.oauth, "email", "apple")).not.toContain("Apple");
    });

    const CATALOGS = { ja, zh, es, fr, hi, ar } as const;
    it.each(Object.keys(CATALOGS) as Array<keyof typeof CATALOGS>)(
        "has its own words in %s",
        (locale) => {
            const own = CATALOGS[locale].admin?.auth as typeof en.admin.auth;
            // Read from the catalog itself: the loader would fill a gap with English.
            expect(own.signIn.continueWithApple).toContain("Apple");
            expect(own.signIn.continueWithApple).not.toBe(label);
            expect(own.oauth.failureReasons.no_account).toBeTruthy();
            expect(own.oauth.failureReasons.no_account).not.toBe(
                en.admin.auth.oauth.failureReasons.no_account
            );
            expect(own.oauth.methods.apple).toBe("Apple");
        }
    );
});
