// MIP-2983: signing in with a passkey, a passkey as the second step, and "Confirm it's you".
// The browser's part (`@simplewebauthn/browser`) and the API are faked; what is under test is
// when each control shows, what ends the autofill request, and what the person is told.
import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useRecentAuthPrompt } from "../components/ui/modal/RecentAuthDialog";
import { SignInFormStyles } from "../components/ui/styles/commonStyle";
import { AuthContext } from "../context/authState";
import { SignInCodeStep } from "../features/admin/components/SignInCodeStep";
import { SignInForm } from "../features/admin/components/SignInForm";
import { signIn } from "../features/admin/services/signin";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { needsRecentAuth } from "../services/mcpConnections";
import { CHALLENGE_FRESH_MS } from "../services/passkeyCeremony";
import { forgetRecentAuth, recentRefusal } from "../services/recentAuth";
import { purplePalette } from "../theme/purplePalette";
import { rememberReturn } from "../utils/pendingReturn";

const web = vi.hoisted(() => ({
    autofill: vi.fn(),
    start: vi.fn(),
    cancel: vi.fn(),
}));
vi.mock("@simplewebauthn/browser", () => ({
    browserSupportsWebAuthnAutofill: web.autofill,
    startAuthentication: web.start,
    WebAuthnAbortService: { cancelCeremony: web.cancel },
}));

const post = vi.fn();
vi.mock("../services/api", async () => ({
    ...(await vi.importActual<typeof import("../services/api")>("../services/api")),
    nonAuthApi: () => ({ post }),
    authApi: (token: string | null) => (token ? { post } : null),
}));
vi.mock("../features/admin/services/signin", () => ({ signIn: vi.fn() }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue(null),
    noteAccountMark: vi.fn(),
    privateProfileFromWire: vi.fn(),
    setPrivateProfile: vi.fn(),
}));

const SESSION = { access: "jwt", user_id: "u1", username: "n" };
const CREDENTIAL = { id: "cred" };
const FAILED = en.admin.auth.signIn.passkeyFailed;

const httpError = (status: number, data: Record<string, unknown> = {}) =>
    new AxiosError("no", "ERR", undefined, undefined, { status, data } as never);
const named = (name: string) => Object.assign(new Error(name), { name });

/** Each path answers from this table; a function is called, anything else is the body. */
let routes: Record<string, unknown>;
let challenges = 0;
const challengeAnswer = () => ({
    challenge_id: `c${++challenges}`,
    publicKey: { challenge: "x" },
});
const calls = (path: string) => post.mock.calls.filter(([p]) => p === path);

const OPTIONS = "/user/signin/passkey/options/";
const VERIFY = "/user/signin/passkey/verify/";
const MFA_OPTIONS = "/user/signin/mfa/passkey/options/";
const MFA_VERIFY = "/user/signin/mfa/passkey/";
const REAUTH_OPTIONS = "/user/passkeys/reauth/options/";
const CONFIRM = "/user/confirm-passkey/";

/** The autofill request waits until the test answers it; the button's answers at once. */
let autofillPick: (credential: unknown) => void;
let sheet: () => Promise<unknown>;

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    forgetRecentAuth();
    challenges = 0;
    routes = {
        [OPTIONS]: challengeAnswer,
        [VERIFY]: SESSION,
        [MFA_OPTIONS]: challengeAnswer,
        [MFA_VERIFY]: SESSION,
        [REAUTH_OPTIONS]: challengeAnswer,
        [CONFIRM]: { required: true, recent_auth_token: "recent-1", expires_in: 600 },
    };
    post.mockImplementation(async (path: string) => {
        const answer = routes[path];
        const value = typeof answer === "function" ? (answer as () => unknown)() : answer;
        if (value instanceof Error) throw value;
        return { data: value };
    });
    // jsdom has none: this is how a page knows the browser has passkeys.
    vi.stubGlobal("PublicKeyCredential", function PublicKeyCredential() {});
    web.autofill.mockResolvedValue(true);
    sheet = async () => CREDENTIAL;
    web.start.mockImplementation(({ useBrowserAutofill }: { useBrowserAutofill: boolean }) =>
        useBrowserAutofill ? new Promise((resolve) => (autofillPick = resolve)) : sheet()
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

const Where = () => {
    const { pathname, search } = useLocation();
    return <p data-testid="where">{pathname + search}</p>;
};

const App = () => {
    const [accessToken, setAccessToken] = useState<string | null>(null);
    return (
        <CssVarsProvider>
            <AuthContext.Provider value={{ accessToken, setAccessToken }}>
                <MemoryRouter initialEntries={["/signin"]}>
                    <Where />
                    <Routes>
                        <Route element={<SignInForm />} path="/signin" />
                        <Route element={<p>next screen</p>} path="*" />
                    </Routes>
                </MemoryRouter>
            </AuthContext.Provider>
        </CssVarsProvider>
    );
};

const passkeyButton = () =>
    screen.queryByRole("button", { name: en.admin.auth.signIn.passkeyButton });
const findPasskeyButton = () =>
    screen.findByRole("button", { name: en.admin.auth.signIn.passkeyButton });
const autofillStarts = () => web.start.mock.calls.filter(([o]) => o.useBrowserAutofill);
const where = () => screen.getByTestId("where").textContent;

const typePassword = () => {
    fireEvent.change(screen.getByPlaceholderText(en.admin.auth.signIn.emailPlaceholder), {
        target: { value: "a@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText(en.admin.auth.signIn.passwordPlaceholder), {
        target: { value: "pw" },
    });
    fireEvent.click(screen.getByRole("button", { name: en.admin.auth.signIn.submit }));
};

describe("the sign-in page", () => {
    it("lets the browser offer passkeys in the email field", () => {
        render(<App />);
        expect(screen.getByPlaceholderText(en.admin.auth.signIn.emailPlaceholder)).toHaveAttribute(
            "autocomplete",
            "username webauthn"
        );
    });

    it("asks nothing and shows nothing in a browser without passkeys", async () => {
        vi.stubGlobal("PublicKeyCredential", undefined);
        render(<App />);
        await act(async () => {});
        expect(passkeyButton()).toBeNull();
        expect(calls(OPTIONS)).toHaveLength(0);
    });

    it("shows nothing while the server has passkeys off", async () => {
        routes[OPTIONS] = httpError(404);
        render(<App />);
        await waitFor(() => expect(calls(OPTIONS)).toHaveLength(1));
        await act(async () => {});
        expect(passkeyButton()).toBeNull();
        expect(web.start).not.toHaveBeenCalled();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("starts autofill only where the browser has conditional mediation", async () => {
        web.autofill.mockResolvedValue(false);
        render(<App />);
        expect(await findPasskeyButton()).toBeInTheDocument();
        await act(async () => {});
        expect(web.start).not.toHaveBeenCalled();
    });

    it("starts autofill on load", async () => {
        render(<App />);
        await waitFor(() => expect(autofillStarts()).toHaveLength(1));
        expect(web.cancel).not.toHaveBeenCalled();
    });

    it("ends the autofill request when a password is submitted, and asks again after", async () => {
        vi.mocked(signIn).mockResolvedValue(undefined);
        render(<App />);
        await waitFor(() => expect(autofillStarts()).toHaveLength(1));
        typePassword();
        await waitFor(() => expect(web.cancel).toHaveBeenCalled());
        await waitFor(() => expect(autofillStarts()).toHaveLength(2));
        // The unused challenge is kept, not fetched again.
        expect(calls(OPTIONS)).toHaveLength(1);
    });

    it("ends the autofill request when the person leaves", async () => {
        const view = render(<App />);
        await waitFor(() => expect(autofillStarts()).toHaveLength(1));
        view.unmount();
        expect(web.cancel).toHaveBeenCalled();
    });

    it("gets a new challenge before the old one expires", async () => {
        vi.useFakeTimers();
        render(<App />);
        await act(async () => vi.advanceTimersByTimeAsync(0));
        expect(calls(OPTIONS)).toHaveLength(1);
        await act(async () => vi.advanceTimersByTimeAsync(CHALLENGE_FRESH_MS + 1000));
        expect(calls(OPTIONS)).toHaveLength(2);
        expect(autofillStarts()).toHaveLength(2);
    });

    it("signs in from autofill and goes back to the app that asked for access", async () => {
        rememberReturn("/oauth/consent?client_id=abc");
        render(<App />);
        await waitFor(() => expect(autofillStarts()).toHaveLength(1));
        await act(async () => autofillPick(CREDENTIAL));
        await waitFor(() => expect(where()).toBe("/oauth/consent?client_id=abc"));
        expect(calls(VERIFY)[0][1]).toEqual({ challenge_id: "c1", credential: CREDENTIAL });
    });

    it("signs in from the button, with the challenge it already holds", async () => {
        rememberReturn("/oauth/consent?client_id=abc");
        render(<App />);
        fireEvent.click(await findPasskeyButton());
        await waitFor(() => expect(where()).toBe("/oauth/consent?client_id=abc"));
        expect(calls(OPTIONS)).toHaveLength(1);
        expect(signIn).not.toHaveBeenCalled();
    });

    it("opens the sheet in the click itself", async () => {
        web.autofill.mockResolvedValue(false);
        render(<App />);
        const button = await findPasskeyButton();
        fireEvent.click(button);
        // Not after an await: some browsers only open their sheet straight from the click.
        expect(web.start).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(where()).toBe("/jointeam"));
    });

    it("says nothing when the sheet is closed", async () => {
        sheet = async () => {
            throw named("NotAllowedError");
        };
        render(<App />);
        fireEvent.click(await findPasskeyButton());
        await waitFor(() => expect(autofillStarts()).toHaveLength(2));
        expect(screen.queryByRole("alert")).toBeNull();
        expect(calls(VERIFY)).toHaveLength(0);
        expect(passkeyButton()).toBeEnabled();
    });

    it.each([
        ["a refused passkey", httpError(401, { code: "passkey_not_accepted" }), FAILED],
        ["too many tries", httpError(429), en.security.errors.throttled],
        ["no network", new AxiosError("offline"), en.admin.auth.errors.network],
    ])("explains %s, and asks again with a new challenge", async (_name, answer, text) => {
        routes[VERIFY] = answer;
        render(<App />);
        fireEvent.click(await findPasskeyButton());
        expect(await screen.findByText(text)).toBeInTheDocument();
        await waitFor(() => expect(calls(OPTIONS)).toHaveLength(2));
        expect(where()).toBe("/signin");
    });
});

describe("two requests close together", () => {
    it("opens the button's sheet again when a late autofill request ended it", async () => {
        let opened = 0;
        sheet = async () => {
            if (++opened === 1) throw named("AbortError");
            return CREDENTIAL;
        };
        render(<App />);
        fireEvent.click(await findPasskeyButton());
        await waitFor(() => expect(where()).toBe("/jointeam"));
        expect(opened).toBe(2);
    });
});

const codeStep = (methods?: string[]) => {
    const onSignedIn = vi.fn().mockResolvedValue(true);
    const onBack = vi.fn();
    render(
        <CssVarsProvider>
            <SignInCodeStep
                methods={methods}
                palette={purplePalette.light}
                styles={SignInFormStyles.light}
                token="pending"
                onBack={onBack}
                onSignedIn={onSignedIn}
            />
        </CssVarsProvider>
    );
    return { onSignedIn, onBack };
};
const instead = () => screen.queryByRole("button", { name: en.security.signIn.usePasskey });
const clickInstead = async () => {
    await act(async () => {});
    fireEvent.click(instead()!);
};

describe("the second step", () => {
    it.each([[undefined], [["totp"]]])("offers no passkey when methods is %j", async (methods) => {
        codeStep(methods);
        await act(async () => {});
        expect(instead()).toBeNull();
        expect(calls(MFA_OPTIONS)).toHaveLength(0);
    });

    it("signs in with a passkey of this account", async () => {
        const { onSignedIn } = codeStep(["totp", "passkey"]);
        await clickInstead();
        await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(SESSION));
        expect(calls(MFA_VERIFY)[0][1]).toEqual({
            mfa_token: "pending",
            challenge_id: "c1",
            credential: CREDENTIAL,
        });
    });

    it("says nothing when the sheet is closed", async () => {
        sheet = async () => {
            throw named("NotAllowedError");
        };
        codeStep(["totp", "passkey"]);
        await clickInstead();
        await act(async () => {});
        expect(screen.queryByRole("alert")).toBeNull();
        expect(instead()).toBeEnabled();
    });

    it("explains a refused passkey", async () => {
        routes[MFA_VERIFY] = httpError(401, { code: "passkey_not_accepted" });
        codeStep(["totp", "passkey"]);
        await clickInstead();
        expect(await screen.findByRole("alert")).toHaveTextContent(FAILED);
    });

    it("goes back to the password when the step has expired", async () => {
        routes[MFA_VERIFY] = httpError(401, { code: "mfa_token_invalid" });
        const { onBack } = codeStep(["totp", "passkey"]);
        await clickInstead();
        await waitFor(() => expect(onBack).toHaveBeenCalledWith(true));
    });

    it("hides the button when the server has passkeys off", async () => {
        routes[MFA_OPTIONS] = httpError(404);
        codeStep(["totp", "passkey"]);
        await waitFor(() => expect(instead()).toBeNull());
    });

    it("opens no sheet once the person has gone back", async () => {
        let answer: (value: unknown) => void = () => {};
        routes[MFA_OPTIONS] = () => new Promise((resolve) => (answer = resolve));
        post.mockImplementation(async (path: string) => {
            const value = (routes[path] as () => unknown)();
            return { data: await value };
        });
        const view = render(
            <CssVarsProvider>
                <SignInCodeStep
                    methods={["totp", "passkey"]}
                    palette={purplePalette.light}
                    styles={SignInFormStyles.light}
                    token="pending"
                    onBack={vi.fn()}
                    onSignedIn={vi.fn()}
                />
            </CssVarsProvider>
        );
        fireEvent.click(instead()!);
        view.unmount();
        await act(async () => answer({ challenge_id: "late", publicKey: { challenge: "x" } }));
        expect(web.start).not.toHaveBeenCalled();
    });

    it("offers nothing in a browser without passkeys", () => {
        vi.stubGlobal("PublicKeyCredential", undefined);
        codeStep(["totp", "passkey"]);
        expect(instead()).toBeNull();
    });
});

const run = vi.fn();
const results: unknown[] = [];

const Prompt = ({ ask }: { ask: true | "passkey" | "signin" }) => {
    const { guard, dialog } = useRecentAuthPrompt();
    return (
        <CssVarsProvider>
            <button
                onClick={() =>
                    void guard<string | undefined>(
                        async (token) => {
                            run(token);
                            return token;
                        },
                        (token) => !token && ask
                    ).then((r) => results.push(r))
                }
            >
                go
            </button>
            {dialog}
        </CssVarsProvider>
    );
};

const openPrompt = async (ask: true | "passkey" | "signin") => {
    render(
        <AuthContext.Provider value={{ accessToken: "jwt", setAccessToken: vi.fn() }}>
            <Prompt ask={ask} />
        </AuthContext.Provider>
    );
    fireEvent.click(screen.getByText("go"));
    expect(await screen.findByText(en.common.recentAuth.title)).toBeInTheDocument();
    await act(async () => {});
};
const useAPasskey = () => screen.queryByRole("button", { name: en.common.recentAuth.usePasskey });
const passwordField = () => screen.queryByLabelText(en.common.recentAuth.passwordLabel);

describe("Confirm it's you", () => {
    beforeEach(() => {
        results.length = 0;
    });

    it("takes a passkey instead of the password and runs the call with its token", async () => {
        await openPrompt(true);
        expect(passwordField()).toBeInTheDocument();
        expect(screen.getByText(en.common.recentAuth.orUsePasskey)).toBeInTheDocument();
        fireEvent.click(useAPasskey()!);
        await waitFor(() => expect(run).toHaveBeenLastCalledWith("recent-1"));
        await waitFor(() => expect(passwordField()).toBeNull());
    });

    it.each([
        ["no passkey on the account", httpError(400)],
        ["passkeys off", httpError(404)],
    ])("is the password alone with %s", async (_name, answer) => {
        routes[REAUTH_OPTIONS] = answer;
        await openPrompt(true);
        expect(passwordField()).toBeInTheDocument();
        expect(useAPasskey()).toBeNull();
    });

    it("says nothing when the sheet is closed", async () => {
        sheet = async () => {
            throw named("NotAllowedError");
        };
        await openPrompt(true);
        fireEvent.click(useAPasskey()!);
        await act(async () => {});
        expect(screen.queryByText(FAILED)).toBeNull();
        expect(passwordField()).toBeInTheDocument();
    });

    it("explains a refused passkey and stays open", async () => {
        routes[CONFIRM] = httpError(401, { code: "passkey_not_accepted" });
        await openPrompt(true);
        fireEvent.click(useAPasskey()!);
        expect(await screen.findByText(FAILED)).toBeInTheDocument();
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("asks an account with no password for the passkey alone", async () => {
        await openPrompt("passkey");
        expect(passwordField()).toBeNull();
        fireEvent.click(useAPasskey()!);
        await waitFor(() => expect(run).toHaveBeenLastCalledWith("recent-1"));
    });

    it("tells an account with neither to sign in again", async () => {
        await openPrompt("signin");
        expect(screen.getByText(en.common.recentAuth.signInAgain)).toBeInTheDocument();
        expect(useAPasskey()).toBeNull();
        expect(calls(REAUTH_OPTIONS)).toHaveLength(0);
        fireEvent.click(screen.getByRole("button", { name: en.common.actions.close }));
        await waitFor(() => expect(results).toEqual([undefined]));
        expect(run).toHaveBeenCalledTimes(1);
    });

    it("reads the server's three refusals", () => {
        const refused = (code: string) => ({ response: { status: 403, data: { code } } });
        expect(recentRefusal(refused("recent_auth_required"))).toBe(true);
        expect(recentRefusal(refused("recent_passkey_required"))).toBe("passkey");
        expect(recentRefusal(refused("recent_signin_required"))).toBe("signin");
        expect(recentRefusal(refused("plan_required"))).toBeNull();
        expect(
            needsRecentAuth({
                ok: false,
                failure: {
                    status: 403,
                    code: "recent_passkey_required",
                    error: "",
                    description: "",
                    redirectTo: null,
                },
            })
        ).toBe("passkey");
    });
});

// MIP-4077: the Mac app has the browser's functions but no passkey sheet, so a request never ends.
describe("in the Mac app", () => {
    const inApp = (agent: string) => {
        vi.stubGlobal("genosDesktop", {});
        vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);
    };
    const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
    afterEach(() => vi.restoreAllMocks());

    it("offers none on the sign-in page, and starts no autofill", async () => {
        inApp(MAC);
        render(<App />);
        await act(async () => {});
        expect(passkeyButton()).toBeNull();
        expect(calls(OPTIONS)).toHaveLength(0);
        expect(web.start).not.toHaveBeenCalled();
    });

    it("leaves the code and the recovery codes in the second step", () => {
        inApp(MAC);
        codeStep(["totp", "passkey"]);
        expect(instead()).toBeNull();
        expect(
            screen.getByLabelText(new RegExp(en.security.signIn.codeLabel))
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: en.security.signIn.useRecovery })
        ).toBeInTheDocument();
    });

    it("asks for the password alone, or for a new sign-in without one", async () => {
        inApp(MAC);
        await openPrompt(true);
        expect(passwordField()).toBeInTheDocument();
        expect(useAPasskey()).toBeNull();
        cleanup();
        await openPrompt("passkey");
        expect(screen.getByText(en.common.recentAuth.signInAgain)).toBeInTheDocument();
        expect(useAPasskey()).toBeNull();
    });

    it("takes a passkey where the app has the sheet of macOS, and opens none by itself", async () => {
        inApp(MAC);
        vi.stubGlobal("genosDesktop", { passkeys: true });
        render(<App />);
        fireEvent.click(await findPasskeyButton());
        await waitFor(() => expect(where()).toBe("/jointeam"));
        expect(autofillStarts()).toHaveLength(0);
        expect(calls(VERIFY)[0][1]).toEqual({ challenge_id: "c1", credential: CREDENTIAL });
    });

    it.each([
        ["says so when macOS refuses at once", 0, true],
        ["says nothing when the person closes the sheet", 3000, false],
    ])("%s", async (_name, after, said) => {
        inApp(MAC);
        vi.stubGlobal("genosDesktop", { passkeys: true });
        render(<App />);
        const button = await findPasskeyButton();
        const now = Date.now();
        sheet = async () => {
            vi.spyOn(Date, "now").mockReturnValue(now + after);
            throw named("NotAllowedError");
        };
        vi.spyOn(Date, "now").mockReturnValue(now);
        fireEvent.click(button);
        await act(async () => {});
        expect(screen.queryByText(FAILED) !== null).toBe(said);
    });

    it("keeps them in the app on Windows, where the system has a sheet", async () => {
        inApp("Mozilla/5.0 (Windows NT 10.0; Win64; x64)");
        render(<App />);
        expect(await findPasskeyButton()).toBeInTheDocument();
    });
});

describe("the new strings", () => {
    const pick = (c: unknown): (string | undefined)[] => {
        const m = c as typeof en;
        return [
            m.admin?.auth?.signIn?.passkeyButton,
            m.admin?.auth?.signIn?.passkeyFailed,
            m.security?.signIn?.usePasskey,
            m.common?.recentAuth?.orUsePasskey,
            m.common?.recentAuth?.usePasskey,
            m.common?.recentAuth?.signInAgain,
        ];
    };

    it.each(Object.entries({ ja, es, fr, zh, ar, hi }))("%s has each one", (_locale, catalog) => {
        const own = pick(catalog);
        const english = pick(en);
        own.forEach((value, i) => {
            expect(value).toBeTruthy();
            expect(value).not.toBe(english[i]);
        });
    });
});
