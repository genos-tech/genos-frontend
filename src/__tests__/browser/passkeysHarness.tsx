/* eslint-disable react-refresh/only-export-components -- a page entry, nothing imports it */
/**
 * The page `PasskeyRealBrowserMIP2984.test.ts` loads: the REAL sign-in form (with its code step),
 * the REAL Settings "Passkeys" section and the REAL AI-app consent page (with "Confirm it's you"),
 * behind a memory router. The test moves between them with `window.__go(path)`.
 *
 * Stand-ins: the session (the harness server stubs `useAuth`), "signed in" (a marker where the app
 * would open the workspace) and "Sign out" (back to the form; the app's own sign-out is not here).
 * `window.__autofill` decides whether this load may offer passkeys in the email field's autofill:
 * a virtual authenticator answers that request by itself, so the other steps turn it off.
 */
import "@fontsource-variable/geist/index.css";
import "../../index.css";

import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

import { OAuthConsentPage } from "../../features/admin/components/OAuthConsentPage";
import { SignInForm } from "../../features/admin/components/SignInForm";
import { PasskeySection } from "../../features/security/PasskeySection";
import { I18nProvider } from "../../i18n";
import { ColorThemeProvider } from "../../theme/ColorThemeProvider";

const w = window as unknown as {
    __autofill: boolean;
    /** The `mediation` of every passkey request the page opened. */
    __gets: string[];
    __go: (path: string) => void;
};
w.__autofill = false;
w.__gets = [];

const available = PublicKeyCredential.isConditionalMediationAvailable.bind(PublicKeyCredential);
PublicKeyCredential.isConditionalMediationAvailable = async () => w.__autofill && available();
const get = navigator.credentials.get.bind(navigator.credentials);
navigator.credentials.get = (options) => {
    w.__gets.push(options?.mediation ?? "modal");
    return get(options);
};

const Nav = () => {
    const navigate = useNavigate();
    w.__go = (path) => void navigate(path);
    return null;
};

const SignedIn = () => {
    const navigate = useNavigate();
    return (
        <button
            data-testid="signed-in"
            type="button"
            onClick={() => {
                localStorage.removeItem("isSigningIn");
                void navigate("/signin");
            }}
        >
            Sign out
        </button>
    );
};

const callback = new URLSearchParams(window.location.search).get("code");

createRoot(document.getElementById("root")!).render(
    <ColorThemeProvider>
        <I18nProvider>
            {callback ? (
                <p data-testid="app-callback">{callback}</p>
            ) : (
                <MemoryRouter>
                    <Nav />
                    <Routes>
                        <Route element={<SignInForm />} path="/signin" />
                        <Route element={<SignedIn />} path="/jointeam" />
                        <Route element={<PasskeySection />} path="/settings" />
                        <Route element={<OAuthConsentPage />} path="/oauth/consent" />
                    </Routes>
                </MemoryRouter>
            )}
        </I18nProvider>
    </ColorThemeProvider>
);
