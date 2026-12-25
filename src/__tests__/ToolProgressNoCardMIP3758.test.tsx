/**
 * A step that ended without its change (MIP-3758): the person rejected the card, or the card
 * could not be prepared. The server sends `refusal_code` on `tool_call_error`; the row says it in
 * the person's language. With no code, or one this client does not know, it says the action
 * couldn't be completed: the server's sentence is written for the model and is not shown.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToolProgressList } from "../features/agentQA/ToolProgressList";
import type { ToolEvent } from "../features/agentQA/types";
import { I18nProvider, loadLocale } from "../i18n";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { LOCALE_STORAGE_KEY } from "../i18n/localeSource";
import { askAgentStream } from "../services/agentApi";

const SENTENCE = "No project 7 you can use. Call list_projects for the ids.";
const LOCALES = { en, ja, zh, es, fr, hi, ar };
type Locale = keyof typeof LOCALES;
const ALL = Object.keys(LOCALES) as Locale[];

const failed = (over: Partial<ToolEvent> = {}): ToolEvent => ({
    step: 1,
    tool_name: "create_task",
    arguments: {},
    status: "error",
    error: SENTENCE,
    ...over,
});

const show = (event: ToolEvent, locale: Locale) => {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    return render(
        <CssVarsProvider>
            <I18nProvider>
                <ToolProgressList events={[event]} />
            </I18nProvider>
        </CssVarsProvider>
    );
};

const label = (locale: Locale, tool = "create_task") =>
    (LOCALES[locale].agentApproval!.toolNames as Record<string, string>)[tool];

beforeAll(async () => {
    await Promise.all(ALL.map((l) => loadLocale(l)));
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
});

describe("a step that ended without its change", () => {
    it.each(ALL)("says the person rejected it, in their language (%s)", (locale) => {
        const { container } = show(
            failed({ refusal_code: "rejected", error: "User rejected this action." }),
            locale
        );
        const word = LOCALES[locale].agentApproval!.stepRejected as string;
        // The words the inbox already uses for a rejected request.
        expect(word).toBe(LOCALES[locale].inbox!.bubble!.rejected);
        expect(screen.getByText(`${label(locale)}: ${word}`)).toBeTruthy();
        expect(container.textContent).not.toContain("User rejected this action.");
    });

    it.each(ALL)("says a card could not be prepared (%s)", (locale) => {
        const { container } = show(failed({ refusal_code: "not_possible" }), locale);
        const words = LOCALES[locale].agentApproval!.notPrepared as string;
        expect(words).toBeTruthy();
        expect(screen.getByText(`${label(locale)}: ${words}`)).toBeTruthy();
        expect(container.textContent).not.toContain(SENTENCE);
    });

    it("has its own words in every language", () => {
        const all = ALL.map((l) => LOCALES[l].agentApproval!.notPrepared);
        expect(new Set(all).size).toBe(ALL.length);
    });

    it.each(ALL)("gives a chat write's reason without `Out of date` (%s)", (locale) => {
        const { container } = show(
            failed({ tool_name: "send_chat_message", refusal_code: "chat_unavailable" }),
            locale
        );
        const reason = (
            LOCALES[locale].agentApproval!.chatWrite!.outOfDateReasons as Record<string, string>
        ).chat_unavailable;
        expect(screen.getByText(`${label(locale, "send_chat_message")}: ${reason}`)).toBeTruthy();
        expect(container.textContent).not.toContain(SENTENCE);
    });

    it.each(ALL)("says any other failure couldn't be completed (%s)", (locale) => {
        const { container } = show(failed(), locale);
        const words = LOCALES[locale].agentApproval!.stepFailed as string;
        expect(words).toBeTruthy();
        expect(screen.getByText(`${label(locale)}: ${words}`)).toBeTruthy();
        expect(container.textContent).not.toContain(SENTENCE);
    });

    it.each(["a_code_from_later", "toString"])("says the same for the code %s", (refusal_code) => {
        show(failed({ refusal_code }), "ja");
        const words = ja.agentApproval!.stepFailed as string;
        expect(screen.getByText(`${label("ja")}: ${words}`)).toBeTruthy();
    });

    it("has its own words for a failure in every language", () => {
        const all = ALL.map((l) => LOCALES[l].agentApproval!.stepFailed);
        expect(new Set(all).size).toBe(ALL.length);
        expect(en.agentApproval.stepFailed).toBe("Couldn't complete that action");
    });

    it("reads the code off the stream", async () => {
        const line = JSON.stringify({
            type: "tool_call_error",
            step: 0,
            tool_name: "create_task",
            error: SENTENCE,
            refusal_code: "not_possible",
        });
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(new Response(`${line}\n`, { status: 200 }))
        );
        const onToolError = vi.fn();

        await askAgentStream({
            query: "q",
            teamId: "t",
            accessToken: "tok",
            onSources: vi.fn(),
            onDelta: vi.fn(),
            onDone: vi.fn(),
            onError: vi.fn(),
            onToolError,
        });

        expect(onToolError).toHaveBeenCalledWith(
            expect.objectContaining({ refusal_code: "not_possible" })
        );
    });
});
