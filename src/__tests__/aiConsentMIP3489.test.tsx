// MIP-3489: the question before a person's data first goes to an AI, on pages the phone app shows.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    AI_CONSENT_VERSION,
    answerAiConsent,
    fetchAskingFirst,
    subscribeAiConsent,
} from "../features/webPart/aiConsent";
import { AiConsentHost } from "../features/webPart/AiConsentHost";
import { AiConsentSetting } from "../features/webPart/AiConsentSetting";
import { AppLegalLinks } from "../features/webPart/AppLegalLinks";

const get = vi.fn();
const put = vi.fn();
vi.mock("../services/api", () => ({
    authApi: (token: string | null) => (token ? { get, put } : null),
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const refusal = () => reply(403, { code: "ai_consent_required" });

/** Stands in for the server: the answers in order. */
const serve = (...answers: Response[]) => {
    const fetched = vi.fn();
    answers.forEach((answer) => fetched.mockResolvedValueOnce(answer));
    vi.stubGlobal("fetch", fetched);
    return fetched;
};

beforeEach(() => {
    get.mockReset();
    put.mockReset().mockResolvedValue({ data: {} });
});
afterEach(() => {
    act(() => answerAiConsent(false));
    vi.unstubAllGlobals();
});

describe("a request the server refuses for the missing yes", () => {
    it("is sent again after the person allows it in the dialog", async () => {
        const fetched = serve(refusal(), reply(200, {}));
        render(<AiConsentHost />);
        const answered = fetchAskingFirst("/ask", { method: "POST" });

        fireEvent.click(await screen.findByRole("button", { name: "Allow" }));

        expect((await answered).status).toBe(200);
        expect(fetched).toHaveBeenCalledTimes(2);
        expect(put).toHaveBeenCalledWith(
            "/ai-consent/",
            { agreed: true, version: AI_CONSENT_VERSION },
            expect.anything()
        );
    });

    it("stays refused on Not now, and nothing is saved", async () => {
        const fetched = serve(refusal());
        render(<AiConsentHost />);
        const answered = fetchAskingFirst("/ask", { method: "POST" });

        fireEvent.click(await screen.findByRole("button", { name: "Not now" }));

        expect((await answered).status).toBe(403);
        expect(fetched).toHaveBeenCalledTimes(1);
        expect(put).not.toHaveBeenCalled();
    });

    it("says so and keeps asking when the yes could not be saved", async () => {
        serve(refusal());
        put.mockRejectedValue({ response: { status: 409 } });
        render(<AiConsentHost />);
        void fetchAskingFirst("/ask", { method: "POST" });

        fireEvent.click(await screen.findByRole("button", { name: "Allow" }));

        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Allow" })).toBeTruthy();
    });

    it("is returned as it is when nothing can ask", async () => {
        const fetched = serve(refusal());
        expect((await fetchAskingFirst("/ask", {})).status).toBe(403);
        expect(fetched).toHaveBeenCalledTimes(1);
    });

    it("leaves every other refusal alone", async () => {
        const asked = vi.fn();
        const off = subscribeAiConsent(asked);
        serve(reply(403, { code: "plan_required" }));
        expect((await fetchAskingFirst("/ask", {})).status).toBe(403);
        expect(asked).not.toHaveBeenCalled();
        off();
    });
});

describe("Settings → Account", () => {
    const account = (required: boolean, agreed: boolean) =>
        get.mockResolvedValue({ data: { required, agreed } });

    it("shows nothing while the server does not ask", async () => {
        account(false, false);
        const { container } = render(<AiConsentSetting />);
        await waitFor(() => expect(get).toHaveBeenCalled());
        await act(async () => {});
        expect(container.textContent).toBe("");
    });

    it("turns the yes off", async () => {
        account(true, true);
        render(<AiConsentSetting />);
        const toggle = (await screen.findByRole("switch")) as HTMLInputElement;
        expect(toggle.checked).toBe(true);

        fireEvent.click(toggle);

        await waitFor(() => expect(toggle.checked).toBe(false));
        expect(put).toHaveBeenCalledWith(
            "/ai-consent/",
            { agreed: false, version: AI_CONSENT_VERSION },
            expect.anything()
        );
    });
});

describe("the privacy policy and the terms inside the app", () => {
    it("asks the app to open each page", () => {
        const heard: { type: string; url?: string }[] = [];
        window.ReactNativeWebView = {
            postMessage: (message) => heard.push(JSON.parse(message)),
        };
        render(<AppLegalLinks />);

        fireEvent.click(screen.getByRole("link", { name: "Privacy Policy" }));
        fireEvent.click(screen.getByRole("link", { name: "Terms of Service" }));

        expect(heard.map((m) => [m.type, new URL(m.url!).pathname])).toEqual([
            ["open-link", "/privacy"],
            ["open-link", "/terms"],
        ]);
        delete window.ReactNativeWebView;
    });
});
