/**
 * A refused approval of a chat write in the step list (MIP-3582). The server sends the reason as
 * a code beside its English sentence (`error_code` on `tool_call_error`); the row says it in the
 * person's language. With no code, or one this client has no words for, it says the action failed.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { useAgentQA } from "../features/agentQA";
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

const SENTENCE = "The message was changed after the card was shown. Nothing was changed.";
const LOCALES = { en, ja, zh, es, fr, hi, ar };
type Locale = keyof typeof LOCALES;

const refused = (over: Partial<ToolEvent> = {}): ToolEvent => ({
    step: 1,
    tool_name: "edit_chat_message",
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

const label = (locale: Locale) =>
    (LOCALES[locale].agentApproval!.toolNames as Record<string, string>).edit_chat_message;
const reasons = (locale: Locale) =>
    LOCALES[locale].agentApproval!.chatWrite!.outOfDateReasons as Record<string, string>;

// The row's words for a named reason: what the card says it will not do, then why.
const said = (locale: Locale, code: string, action: "send" | "edit" | "delete" = "edit") => {
    const header = LOCALES[locale].agentApproval!.chatWrite!.outOfDate![action] as string;
    return `${header}${header.endsWith("。") ? "" : " "}${reasons(locale)[code]}`;
};

beforeAll(async () => {
    await Promise.all((Object.keys(LOCALES) as Locale[]).map((l) => loadLocale(l)));
});

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
});

describe("a refused chat write in the step list", () => {
    it.each(Object.keys(LOCALES) as Locale[])(
        "says why in the person's language (%s)",
        (locale) => {
            const { container } = show(refused({ error_code: "message_changed" }), locale);
            expect(
                screen.getByText(`${label(locale)}: ${said(locale, "message_changed")}`)
            ).toBeTruthy();
            expect(container.textContent).not.toContain(SENTENCE);
        }
    );

    it.each(Object.keys(en.agentApproval.chatWrite.outOfDateReasons))(
        "has the app's words for `%s`",
        (code) => {
            const { container } = show(refused({ error_code: code }), "ja");
            expect(screen.getByText(`${label("ja")}: ${said("ja", code)}`)).toBeTruthy();
            expect(container.textContent).not.toContain(SENTENCE);
        }
    );

    it.each(["send", "edit", "delete"] as const)(
        "says that nothing was done for a %s",
        (action) => {
            const tool_name = `${action}_chat_message`;
            show(refused({ tool_name, error_code: "chat_archived" }), "en");
            const name = (en.agentApproval.toolNames as Record<string, string>)[tool_name];
            expect(
                screen.getByText(`${name}: ${said("en", "chat_archived", action)}`)
            ).toBeTruthy();
        }
    );

    it.each([undefined, "a_code_from_later", "toString", "__proto__", ""])(
        "says the action failed for the code %s",
        (error_code) => {
            show(refused({ error_code }), "ja");
            const words = ja.agentApproval!.stepFailed as string;
            expect(screen.getByText(`${label("ja")}: ${words}`)).toBeTruthy();
        }
    );
});

describe("the code on its way to the row", () => {
    const stream = (extra: Record<string, unknown>) => {
        const lines = [
            {
                type: "tool_call_start",
                step: 1,
                tool_name: "edit_chat_message",
                arguments: {},
            },
            {
                type: "tool_call_error",
                step: 1,
                tool_name: "edit_chat_message",
                error: SENTENCE,
                ...extra,
            },
            { type: "done" },
        ];
        const body = lines.map((l) => `${JSON.stringify(l)}\n`).join("");
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status: 200 })));
    };

    const onError = async (extra: Record<string, unknown>) => {
        stream(extra);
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
        return onToolError.mock.calls[0][0] as Record<string, unknown>;
    };

    it("is read from the stream", async () => {
        expect((await onError({ error_code: "message_changed" })).error_code).toBe(
            "message_changed"
        );
    });

    it.each([{}, { error_code: 4 }, { error_code: null }])(
        "adds no key when the event has no code in words (%o)",
        async (extra) => {
            expect("error_code" in (await onError(extra))).toBe(false);
        }
    );

    it("is kept on the turn's step", async () => {
        stream({ error_code: "chat_archived" });
        const { result } = renderHook(() => useAgentQA({ accessToken: "tok", teamId: "t" }));
        await act(async () => {
            result.current.onAsk("q");
        });
        await vi.waitFor(() => expect(result.current.ask.isStreaming).toBe(false));
        const turn = result.current.ask.toolEvents.length
            ? result.current.ask.toolEvents
            : result.current.turns.at(-1)!.toolEvents;
        expect(turn).toEqual([
            expect.objectContaining({ status: "error", error_code: "chat_archived" }),
        ]);
    });
});
