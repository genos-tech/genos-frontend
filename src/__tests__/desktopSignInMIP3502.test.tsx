/**
 * Google / GitHub sign-in and connect inside the Genos desktop app (MIP-3502): the page swaps the
 * one-time code with its own session, and nothing of it happens in a browser.
 */
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { answerSignIn } from "../features/desktop/appSignIn";
import { DesktopSignInBridge } from "../features/desktop/DesktopSignInBridge";
import { redirectToOAuthConnect } from "../features/integrations/services/oauth";

const mocks = vi.hoisted(() => ({
    post: vi.fn(),
    get: vi.fn(),
    refresh: vi.fn(),
    auth: { accessToken: null as string | null },
}));

vi.mock("../services/api", () => ({
    authApi: (token: string | null) => (token ? { post: mocks.post, get: mocks.get } : null),
}));
vi.mock("../services/refreshSession", () => ({ refreshSession: mocks.refresh }));
vi.mock("../context/authState", () => ({ useAuth: () => mocks.auth }));

const BASE = import.meta.env.VITE_API_BASE_URL;

const answer = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
const fetchMock = vi.fn<typeof fetch>();

const finish = {
    step: "finish",
    kind: "login",
    code: "c".repeat(43),
    codeVerifier: "v".repeat(43),
    clientId: "desktop",
    redirectUri: "dev.genosai.desktop:/oauth",
};
const sent = {
    client_id: "desktop",
    redirect_uri: "dev.genosai.desktop:/oauth",
    code: "c".repeat(43),
    code_verifier: "v".repeat(43),
};
const axiosError = (status: number, data: unknown) =>
    Object.assign(new Error("refused"), { isAxiosError: true, response: { status, data } });

beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.accessToken = null;
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
    delete window.genosDesktop;
    vi.unstubAllGlobals();
});

describe("is browser sign-in switched on", () => {
    it.each([
        [400, { error: "invalid_client" }, { ok: true }],
        [404, { detail: "Not found." }, { ok: false, reason: "off" }],
        [429, { detail: "throttled" }, { ok: false, reason: "failed" }],
        [500, {}, { ok: false, reason: "failed" }],
    ])("answers from a %i", async (status, body, expected) => {
        fetchMock.mockResolvedValue(answer(status, body));
        await expect(answerSignIn(null, { step: "check" })).resolves.toEqual(expected);
        expect(fetchMock).toHaveBeenCalledWith(
            `${BASE}/oauth/app/exchange/`,
            expect.objectContaining({ method: "POST", body: "{}" })
        );
    });

    it("is a failure without a network", async () => {
        fetchMock.mockRejectedValue(new TypeError("offline"));
        await expect(answerSignIn(null, { step: "check" })).resolves.toEqual({
            ok: false,
            reason: "failed",
        });
    });

    it("starts no sign-in over a person who is signed in", async () => {
        await expect(answerSignIn("token", { step: "check" })).resolves.toEqual({
            ok: false,
            reason: "signed_in",
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe("finishing a sign-in", () => {
    it("swaps code and secret, with the cookie, and says which account", async () => {
        fetchMock
            .mockResolvedValueOnce(answer(200, { access: "new-access" }))
            .mockResolvedValueOnce(answer(200, { username: "Ann", email: "ann@example.com" }));
        await expect(answerSignIn(null, finish)).resolves.toEqual({
            ok: true,
            account: { name: "Ann", email: "ann@example.com" },
        });
        const [url, init] = fetchMock.mock.calls[0]!;
        expect(url).toBe(`${BASE}/oauth/app/exchange/`);
        expect(init).toMatchObject({ method: "POST", credentials: "include" });
        expect(JSON.parse(init!.body as string)).toEqual(sent);
        expect(fetchMock.mock.calls[1]![0]).toBe(`${BASE}/user/me/`);
        expect(fetchMock.mock.calls[1]![1]!.headers).toEqual({
            Authorization: "Bearer new-access",
        });
    });

    it("still succeeds when the account cannot be read", async () => {
        fetchMock
            .mockResolvedValueOnce(answer(200, { access: "new-access" }))
            .mockRejectedValueOnce(new TypeError("offline"));
        await expect(answerSignIn(null, finish)).resolves.toEqual({ ok: true });
    });

    it.each([
        [400, { error: "invalid_grant" }, "invalid_grant"],
        [403, { error: "mfa_password_only" }, "mfa_password_only"],
        [500, "oops", "failed"],
    ])("passes on the server's reason (%i)", async (status, body, reason) => {
        fetchMock.mockResolvedValue(answer(status, body));
        await expect(answerSignIn(null, finish)).resolves.toEqual({ ok: false, reason });
    });

    it("finishes a connect as the signed-in person", async () => {
        fetchMock.mockResolvedValue(answer(200, { connected: true }));
        await expect(answerSignIn("token", { ...finish, kind: "connect" })).resolves.toEqual({
            ok: true,
        });
        const [url, init] = fetchMock.mock.calls[0]!;
        expect(url).toBe(`${BASE}/oauth/app/connect/finish/`);
        expect(init!.headers).toMatchObject({ Authorization: "Bearer token" });
        expect(JSON.parse(init!.body as string)).toEqual(sent);
    });

    it("gets a new token once when the old one has run out", async () => {
        fetchMock
            .mockResolvedValueOnce(answer(401, {}))
            .mockResolvedValueOnce(answer(200, { connected: true }));
        mocks.refresh.mockResolvedValue({ kind: "ok", access: "fresh" });
        await expect(answerSignIn("stale", { ...finish, kind: "connect" })).resolves.toEqual({
            ok: true,
        });
        expect(fetchMock.mock.calls[1]![1]!.headers).toMatchObject({
            Authorization: "Bearer fresh",
        });
    });

    it("does not connect when nobody is signed in", async () => {
        mocks.refresh.mockResolvedValue({ kind: "unauthenticated" });
        await expect(answerSignIn(null, { ...finish, kind: "connect" })).resolves.toEqual({
            ok: false,
            reason: "not_authenticated",
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("refuses a question it does not know", async () => {
        await expect(answerSignIn(null, { step: "other" })).resolves.toEqual({
            ok: false,
            reason: "failed",
        });
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe("the bridge", () => {
    it("does nothing in a browser", () => {
        expect(() => render(<DesktopSignInBridge />)).not.toThrow();
    });

    it("registers once and answers with the token of the moment", async () => {
        const remove = vi.fn();
        const onSignIn = vi.fn((handler: (question: object) => Promise<unknown>) => {
            void handler;
            return remove;
        });
        window.genosDesktop = { onSignIn } as unknown as Window["genosDesktop"];
        const view = render(<DesktopSignInBridge />);
        mocks.auth.accessToken = "token";
        view.rerender(<DesktopSignInBridge />);
        expect(onSignIn).toHaveBeenCalledOnce();
        await expect(onSignIn.mock.calls[0]![0]({ step: "check" })).resolves.toEqual({
            ok: false,
            reason: "signed_in",
        });
        view.unmount();
        expect(remove).toHaveBeenCalledOnce();
    });

    it("leaves an older desktop app alone", () => {
        window.genosDesktop = { onCapture: vi.fn() } as unknown as Window["genosDesktop"];
        expect(() => render(<DesktopSignInBridge />)).not.toThrow();
    });
});

describe("Connect in the desktop app", () => {
    type Request = (params: Record<string, string>) => Promise<string | null>;
    const params = { client_id: "desktop", code_challenge: "x", state: "s" };
    const setUp = (outcome?: "opened" | "unavailable" | "failed") => {
        const connectAccount = vi.fn(async (_provider: string, request: Request) => {
            const url = await request(params);
            return outcome ?? (url ? "opened" : "unavailable");
        });
        window.genosDesktop = { connectAccount } as unknown as Window["genosDesktop"];
        return connectAccount;
    };
    const location = { href: "https://genosai.dev/workspace" };
    beforeEach(() => {
        location.href = "https://genosai.dev/workspace";
        vi.stubGlobal("location", location);
        localStorage.setItem("teamId", "team-1");
    });

    it("asks the server for a link and leaves the page where it is", async () => {
        const connectAccount = setUp();
        mocks.post.mockResolvedValue({ data: { url: "https://api.example/start" } });
        const onError = vi.fn();
        await expect(redirectToOAuthConnect("github", "token", "/x", onError)).resolves.toBe(
            false
        );
        expect(connectAccount).toHaveBeenCalledWith("github", expect.any(Function));
        expect(mocks.post).toHaveBeenCalledExactlyOnceWith("/oauth/app/github/connect/", {
            ...params,
            team_id: "team-1",
        });
        expect(onError).not.toHaveBeenCalled();
        expect(location.href).toBe("https://genosai.dev/workspace");
    });

    it("names the account an installation is for", async () => {
        setUp();
        mocks.post.mockResolvedValue({ data: { url: "https://api.example/start" } });
        await redirectToOAuthConnect("github", "token", "/x", vi.fn(), { accountId: 7 });
        expect(mocks.post.mock.calls[0]![1]).toMatchObject({
            install: true,
            install_account_id: 7,
        });
    });

    it("goes the web's way while the switch is off, where the app says what it cannot do", async () => {
        setUp();
        mocks.post
            .mockRejectedValueOnce(axiosError(404, { detail: "Not found." }))
            .mockResolvedValueOnce({ data: { url: "https://accounts.google.com/x" } });
        // False: the app stops that navigation, so the button must not stay busy.
        await expect(redirectToOAuthConnect("google", "token")).resolves.toBe(false);
        expect(mocks.post.mock.calls[1]![0]).toBe("/oauth/google/initiate/");
        expect(location.href).toBe("https://accounts.google.com/x");
    });

    it("shows the server's refusal as the web does", async () => {
        setUp();
        vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.post.mockRejectedValue(axiosError(400, { error: "team_required" }));
        const onError = vi.fn();
        await expect(redirectToOAuthConnect("github", "token", "/x", onError)).resolves.toBe(
            false
        );
        expect(onError).toHaveBeenCalledOnce();
        expect(onError.mock.calls[0]![0]).toMatch(/team/i);
        expect(mocks.post).toHaveBeenCalledOnce();
    });

    it("goes no further when the app could not open the link", async () => {
        setUp("failed");
        mocks.post.mockResolvedValue({ data: { url: "https://api.example/start" } });
        const onError = vi.fn();
        await expect(redirectToOAuthConnect("google", "token", "/x", onError)).resolves.toBe(
            false
        );
        expect(mocks.post).toHaveBeenCalledOnce();
        expect(location.href).toBe("https://genosai.dev/workspace");
    });

    it("is the web's own flow in a browser", async () => {
        mocks.post.mockResolvedValue({ data: { url: "https://accounts.google.com/x" } });
        await redirectToOAuthConnect("google", "token");
        expect(mocks.post).toHaveBeenCalledExactlyOnceWith(
            "/oauth/google/initiate/",
            { intent: "connect", next: "/workspace/integrations" },
            { withCredentials: true }
        );
    });
});
