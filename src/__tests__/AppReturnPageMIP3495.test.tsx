/**
 * `/oauth/app` (MIP-3495): the question between a provider and a Genos app. Pinned here: it asks
 * before anything goes to the app, it only ever opens an app's own address, it leaves the session of
 * this browser alone, and each way it can end says what to do next.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppReturnPage } from "../features/admin/components/AppReturnPage";
import { isAppAddress } from "../features/admin/services/appReturn";

const REQUEST = {
    id: "11111111-1111-4111-8111-111111111111",
    kind: "login",
    app: "desktop",
    provider: "google",
    account: { name: "Aiko", email: "aiko@example.com" },
};
const APP_URL = "dev.genosai.desktop:/oauth?code=the-code&state=s";

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn();
const assign = vi.fn();

const renderAt = (search = "", path = "/oauth/app") =>
    render(
        <CssVarsProvider>
            <MemoryRouter initialEntries={[`${path}${search}`]}>
                <AppReturnPage />
            </MemoryRouter>
        </CssVarsProvider>
    );
const press = async (name: string) => fireEvent.click(await screen.findByRole("button", { name }));

describe("AppReturnPage", () => {
    beforeEach(() => {
        fetchMock.mockReset();
        assign.mockReset();
        localStorage.clear();
        vi.stubGlobal("fetch", fetchMock);
        vi.stubGlobal("location", { ...window.location, assign });
    });
    afterEach(() => vi.unstubAllGlobals());

    it("names the app and the account, and sends nothing before the answer", async () => {
        fetchMock.mockResolvedValueOnce(answer(REQUEST));
        renderAt();
        expect(
            await screen.findByRole("heading", { name: "Sign in to the Genos desktop app?" })
        ).toBeInTheDocument();
        expect(screen.getByText("aiko@example.com")).toBeInTheDocument();
        expect(screen.getByText(/Only continue if you just started this/)).toBeInTheDocument();
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(assign).not.toHaveBeenCalled();
    });

    it("Continue answers this request, opens the app, and can open it again", async () => {
        fetchMock.mockResolvedValueOnce(answer(REQUEST));
        fetchMock.mockResolvedValueOnce(answer({ url: APP_URL }));
        const { container } = renderAt();
        await press("Continue");
        await waitFor(() => expect(assign).toHaveBeenCalledWith(APP_URL));
        const [url, init] = fetchMock.mock.calls[1];
        expect(url).toMatch(/\/oauth\/app\/decision\/$/);
        expect(init.credentials).toBe("include");
        expect(JSON.parse(init.body)).toEqual({ id: REQUEST.id, allow: true });
        expect(screen.getByRole("heading", { name: "Go to the Genos desktop app" })).toHaveFocus();
        await press("Open the app");
        expect(assign).toHaveBeenCalledTimes(2);
        // The code is not readable in the page.
        expect(container.innerHTML).not.toContain("the-code");
    });

    it("Cancel tells the app and says that nothing was sent", async () => {
        fetchMock.mockResolvedValueOnce(answer(REQUEST));
        fetchMock.mockResolvedValueOnce(
            answer({ url: "dev.genosai.desktop:/oauth?error=access_denied&state=s" })
        );
        renderAt();
        await press("Cancel");
        expect(await screen.findByRole("heading", { name: "Cancelled" })).toHaveFocus();
        expect(JSON.parse(fetchMock.mock.calls[1][1].body).allow).toBe(false);
        expect(assign).toHaveBeenCalledTimes(1);
    });

    it("never opens an address that is not an app's", async () => {
        for (const url of [
            "https://evil.example/?code=1",
            "javascript:alert(1)//dev.genosai.desktop:/oauth?",
            "dev.genosai.desktop.evil:/oauth?code=1",
            "dev.genosai.desktop://evil/oauth?code=1",
            undefined,
        ]) {
            expect(isAppAddress(url)).toBe(false);
        }
        expect(isAppAddress("dev.genosai.app:/oauth?code=1")).toBe(true);
        fetchMock.mockResolvedValueOnce(answer(REQUEST));
        fetchMock.mockResolvedValueOnce(answer({ url: "https://evil.example/" }));
        renderAt();
        await press("Continue");
        expect(await screen.findByRole("alert")).toHaveTextContent(/could not be reached/);
        expect(assign).not.toHaveBeenCalled();
    });

    it("asks a different question for connecting an account", async () => {
        fetchMock.mockResolvedValueOnce(
            answer({ ...REQUEST, kind: "connect", app: "phone", provider: "github" })
        );
        renderAt();
        expect(
            await screen.findByRole("heading", { name: "Connect GitHub to Genos?" })
        ).toBeInTheDocument();
        expect(screen.getByText(/The GitHub account you just chose/)).toBeInTheDocument();
    });

    it("a request that is over says so and points back to the app", async () => {
        fetchMock.mockResolvedValueOnce(answer({ error: "nothing_pending" }, 404));
        renderAt();
        expect(await screen.findByRole("alert")).toHaveTextContent(/already answered/);
        expect(screen.getByText(/Go back to the app and start again/)).toBeInTheDocument();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("a request that ran out while the page was open is over too", async () => {
        fetchMock.mockResolvedValueOnce(answer(REQUEST));
        fetchMock.mockResolvedValueOnce(answer({ error: "nothing_pending" }, 404));
        renderAt();
        await press("Continue");
        expect(await screen.findByRole("alert")).toHaveTextContent(/already answered/);
        expect(assign).not.toHaveBeenCalled();
    });

    it("can try again when the api did not answer", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError("offline"));
        fetchMock.mockResolvedValueOnce(answer(REQUEST));
        renderAt();
        await press("Try again");
        expect(await screen.findByText("aiko@example.com")).toBeInTheDocument();
    });

    it.each([
        ["?error=app_request_invalid", /incomplete or too old/],
        ["?error=invalid_state", /started in another browser/],
        ["?error=consent_denied", /did not give permission/],
        ["?error=account_inactive", /suspended/],
        ["?error=mfa_password_only", /two-step verification/],
        ["?error=email_in_use&primary=email", /already exists.*your email and password instead/],
        ["?error=constructor", /OAuth flow failed/],
    ])("explains %s without asking the api", async (search, text) => {
        renderAt(search);
        expect(await screen.findByRole("alert")).toHaveTextContent(text);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("does not touch the session of this browser", async () => {
        localStorage.setItem("isSigningIn", "yes");
        localStorage.setItem("userId", "someone-else");
        fetchMock.mockResolvedValueOnce(answer(REQUEST));
        fetchMock.mockResolvedValueOnce(answer({ url: APP_URL }));
        renderAt();
        await press("Continue");
        await waitFor(() => expect(assign).toHaveBeenCalled());
        expect(localStorage.getItem("userId")).toBe("someone-else");
        expect(localStorage.getItem("isSigningIn")).toBe("yes");
        expect(fetchMock.mock.calls.every(([url]) => /\/oauth\/app\//.test(url))).toBe(true);
    });

    it("opens the Mac app's return over https, and no other https address", () => {
        expect(isAppAddress("https://genosai.dev/oauth/app/return?code=c&state=s")).toBe(true);
        for (const url of [
            "https://genosai.dev/oauth/app/return",
            "https://genosai.dev/oauth/app/return/x?code=c",
            "https://genosai.dev/oauth/app?code=c",
            "https://genosai.dev.evil.example/oauth/app/return?code=c",
            "https://evil.example/https://genosai.dev/oauth/app/return?code=c",
            "http://genosai.dev/oauth/app/return?code=c",
        ]) {
            expect(isAppAddress(url), url).toBe(false);
        }
    });

    it("a return address loaded by a browser sends nothing and drops the code", async () => {
        const replace = vi.spyOn(window.history, "replaceState");
        const { container } = renderAt("?code=the-code&state=s", "/oauth/app/return");
        expect(
            await screen.findByRole("heading", { name: "Go back to Genos" })
        ).toBeInTheDocument();
        expect(replace).toHaveBeenCalledWith(null, "", "/oauth/app/return");
        expect(fetchMock).not.toHaveBeenCalled();
        expect(assign).not.toHaveBeenCalled();
        expect(container.innerHTML).not.toContain("the-code");
        replace.mockRestore();
    });

    it("Continue sends the phone app its https return (MIP-4112)", async () => {
        const back = "https://genosai.dev/oauth/app/return?code=the-code&state=s";
        fetchMock.mockResolvedValueOnce(answer({ ...REQUEST, app: "phone" }));
        fetchMock.mockResolvedValueOnce(answer({ url: back }));
        renderAt();
        await press("Continue");
        await waitFor(() => expect(assign).toHaveBeenCalledWith(back));
    });

    it.each([
        ["update_mac_app", /Update Genos for Mac/],
        ["update_phone_app", /Update Genos on your iPhone/],
    ])("tells an older app to update: %s", async (reason, text) => {
        renderAt(`?error=${reason}`);
        expect(await screen.findByRole("alert")).toHaveTextContent(text);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
