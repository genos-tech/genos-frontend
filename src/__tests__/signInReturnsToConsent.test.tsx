/**
 * Signing in from the AI-app consent page goes back to it, past the guest-route guard.
 */
import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthContext } from "../context/authState";
import { GuestGuard } from "../features/admin/authGuard";
import { SignInForm } from "../features/admin/components/SignInForm";
import { signIn } from "../features/admin/services/signin";
import { enFull as en } from "../i18n/locales/en/full";
import { rememberReturn } from "../utils/pendingReturn";

vi.mock("../features/admin/services/signin", () => ({ signIn: vi.fn() }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue(null),
    noteAccountMark: vi.fn(),
    privateProfileFromWire: vi.fn(),
    setPrivateProfile: vi.fn(),
}));

const App = () => {
    const [accessToken, setAccessToken] = useState<string | null>(null);
    return (
        <CssVarsProvider>
            <AuthContext.Provider value={{ accessToken, setAccessToken }}>
                <BrowserRouter>
                    <Routes>
                        <Route element={<GuestGuard />}>
                            <Route element={<SignInForm />} path="/signin" />
                        </Route>
                        <Route element={<p>consent screen</p>} path="/oauth/consent" />
                        <Route element={<p>team picker</p>} path="/jointeam" />
                    </Routes>
                </BrowserRouter>
            </AuthContext.Provider>
        </CssVarsProvider>
    );
};

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/signin");
});

const submit = async () => {
    vi.mocked(signIn).mockResolvedValue({ access: "a", user_id: "u1" } as never);
    render(<App />);
    const c = en.admin.auth.signIn;
    const email = await screen.findByPlaceholderText(c.emailPlaceholder);
    fireEvent.change(email, { target: { value: "pat@example.com" } });
    fireEvent.change(screen.getByPlaceholderText(c.passwordPlaceholder), {
        target: { value: "pw" },
    });
    await act(async () => {
        fireEvent.submit(email.closest("form")!);
    });
};

describe("signing in on the way to the consent page", () => {
    it("returns to it with the query", async () => {
        rememberReturn("/oauth/consent?client_id=abc");
        await submit();
        expect(await screen.findByText("consent screen")).toBeTruthy();
        expect(window.location.pathname + window.location.search).toBe(
            "/oauth/consent?client_id=abc"
        );
    });

    it("goes to the team picker when nothing is waiting", async () => {
        await submit();
        expect(await screen.findByText("team picker")).toBeTruthy();
    });

    it("still redirects a signed-in person who opens the sign-in address", async () => {
        localStorage.setItem("isSigningIn", "yes");
        render(<App />);
        expect(await screen.findByText("team picker")).toBeTruthy();
    });
});
