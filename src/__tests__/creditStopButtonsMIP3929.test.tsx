/**
 * MIP-3929: a request that stopped partway because the AI credits ran out offers "Buy credits" and
 * "Upgrade plan", as the refusal before a request does.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { AgentTurn } from "../features/agentQA/AgentTurn";
import { buildAgentTurnLabels } from "../features/agentQA/agentTurnLabels";
import { CREDIT_PACKS_PATH, PLANS_PATH } from "../features/billing/billingPaths";
import { getMessages, loadLocale, type Locale } from "../i18n";
import * as appNavigate from "../services/appNavigate";

const LOCALES: Locale[] = ["en", "ja", "zh", "es", "fr", "hi", "ar"];

// genos-api's own string, word for word (agent/controller.py).
const PARTWAY =
    "You've run out of AI credits, so this request stopped partway. " +
    "Your credits reset at the start of next month — or upgrade your plan to keep going now.";

beforeAll(async () => {
    await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
});

afterEach(() => {
    delete window.ReactNativeWebView;
    sessionStorage.clear();
    vi.restoreAllMocks();
});

const show = (locale: Locale, askError: string) =>
    render(
        <CssVarsProvider>
            <AgentTurn
                answer=""
                answerSources={[]}
                askedQuery="q"
                askError={askError}
                isCurrent={false}
                labels={buildAgentTurnLabels(getMessages(locale), "spotlight")}
                toolEvents={[]}
                onPreview={vi.fn()}
            />
        </CssVarsProvider>
    );

const words = (locale: Locale) => getMessages(locale).services.agent;
const button = (name: string) => screen.queryByRole("button", { name });

describe("credits that run out partway through a request", () => {
    it.each(LOCALES)("offers both buttons in %s", (locale) => {
        show(locale, PARTWAY);
        expect(button(words(locale).outOfCreditsBuy)).toBeTruthy();
        expect(button(words(locale).outOfCreditsUpgrade)).toBeTruthy();
    });

    it("sends each button to its page", () => {
        const navigate = vi.spyOn(appNavigate, "requestAppNavigate").mockImplementation(() => {});
        show("en", PARTWAY);
        fireEvent.click(button(words("en").outOfCreditsBuy)!);
        fireEvent.click(button(words("en").outOfCreditsUpgrade)!);
        expect(navigate.mock.calls).toEqual([[CREDIT_PACKS_PATH], [PLANS_PATH]]);
    });

    it("offers nothing to buy inside the phone app", () => {
        window.ReactNativeWebView = { postMessage: vi.fn() };
        sessionStorage.setItem("genos-web-part", "screen");
        show("en", PARTWAY);
        expect(button(words("en").outOfCreditsBuy)).toBeNull();
        expect(button(words("en").outOfCreditsUpgrade)).toBeNull();
    });

    it("offers nothing under another error", () => {
        show(
            "en",
            "This request grew too large to finish. Try narrowing it to a more specific question."
        );
        expect(button(words("en").outOfCreditsBuy)).toBeNull();
    });
});
