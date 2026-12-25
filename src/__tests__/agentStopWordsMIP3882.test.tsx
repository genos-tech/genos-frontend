/**
 * MIP-3882: a declined request, the request size limit, used-up credits, a write that was too long,
 * and the two notices under a cut-off or stopped answer read in the person's language.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { AgentTurn } from "../features/agentQA/AgentTurn";
import { buildAgentTurnLabels } from "../features/agentQA/agentTurnLabels";
import { readableAgentError, readableAnswer } from "../features/agentQA/readableAiError";
import { HistorySessionDetailView } from "../features/spotlight/SpotlightContent";
import { saveThreadAskAsNote } from "../features/threadAsk/saveThreadAskAsNote";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";
import { fmt, getMessages, loadLocale, type Locale } from "../i18n";
import { I18nContext } from "../i18n/i18nContext";
import { withAgentStops } from "../i18n/sections/agentStops";
import { authApi } from "../services/api";

vi.mock("../services/api", () => ({ authApi: vi.fn(), nonAuthApi: vi.fn() }));

const LOCALES: Locale[] = ["en", "ja", "zh", "es", "fr", "hi", "ar"];

// genos-api's own strings, word for word (agent/controller.py).
const ERRORS = [
    [
        "a declined request",
        "The AI model declined to answer this request. " +
            "Try rephrasing it or asking about something more specific.",
        "declined",
    ],
    [
        "the request size limit",
        "This request grew too large to finish. Try narrowing it to a more specific question.",
        "requestTooLarge",
    ],
    [
        "used-up credits",
        "You've run out of AI credits, so this request stopped partway. " +
            "Your credits reset at the start of next month — or upgrade your " +
            "plan to keep going now.",
        "creditsRanOut",
    ],
    [
        "a write that was too long",
        "That was too long to write in one go, so nothing was proposed. " +
            "Ask for it in smaller parts (for example a few tasks at a time, or one section at a time), " +
            "or ask for a shorter version.",
        "writeTooLong",
    ],
] as const;

const CUT_OFF =
    "\n\n*(This reply was cut off because it reached the length limit. Ask me to continue, " +
    "or, if you asked me to write something, ask for it in smaller parts.)*";
const stopped = (check: string) =>
    `\n\n*(This reply was stopped early by the AI model's ${check}, so it may be incomplete. ` +
    "Try rephrasing, or ask me to continue.)*";
const CHECKS = [
    ["safety check", "checkSafety"],
    ["check against repeating existing text", "checkRepeatedText"],
    ["blocked-terms check", "checkBlockedTerms"],
    ["content policy", "checkContentPolicy"],
    ["personal-data check", "checkPersonalData"],
    ["content filter", "checkContentFilter"],
] as const;

const statesOf = (locale: Locale) => ({
    ...getMessages(locale).spotlight.states,
    ...withAgentStops(getMessages(locale)).agentStops,
});
const cutOffIn = (locale: Locale) => `\n\n*(${statesOf(locale).cutOffNotice})*`;
const stoppedIn = (locale: Locale, key: (typeof CHECKS)[number][1]) =>
    `\n\n*(${fmt(statesOf(locale).stoppedNotice, { check: statesOf(locale)[key] })})*`;

beforeAll(async () => {
    await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
});

const turn = (locale: Locale, props: { answer: string; askError: string | null }) => (
    <CssVarsProvider>
        <AgentTurn
            answerSources={[]}
            askedQuery="q"
            isCurrent={false}
            labels={buildAgentTurnLabels(getMessages(locale), "spotlight")}
            toolEvents={[]}
            onPreview={vi.fn()}
            {...props}
        />
    </CssVarsProvider>
);

const history = (locale: Locale, answer: string, error: string | null) => (
    <I18nContext.Provider value={{ t: getMessages(locale), locale, setLocale: () => {} }}>
        <CssVarsProvider>
            <UrlLinkModalProvider value={null as never}>
                <HistorySessionDetailView
                    inset={0}
                    isLoading={false}
                    layout="bubble"
                    ts={getMessages(locale).spotlight}
                    detail={{
                        session_id: "s1",
                        created_at: "2026-11-28T10:00:00Z",
                        last_active_at: "2026-11-28T10:00:00Z",
                        turns: [
                            {
                                run_id: "r1",
                                query: "q",
                                answer,
                                status: error ? "error" : "done",
                                error,
                                started_at: "2026-11-28T10:00:00Z",
                                sources: [],
                            },
                        ],
                    }}
                    onPreview={vi.fn()}
                />
            </UrlLinkModalProvider>
        </CssVarsProvider>
    </I18nContext.Provider>
);

const savedNote = async (answer: string, askError: string | null) => {
    const post = vi.fn(async (_url: string, _body: unknown) => ({ data: { noteId: 5 } }));
    vi.mocked(authApi).mockReturnValue({ post } as never);
    await saveThreadAskAsNote({
        accessToken: "tok",
        teamId: "t1",
        myself: { userId: "u1", userName: "Me", teamId: "t1" },
        chatType: 1,
        chatId: 2,
        threadId: 3,
        title: "T",
        summaryText: "S",
        turns: [{ id: "1", askedQuery: "q", answer, answerSources: [], askError, toolEvents: [] }],
        summarySectionLabel: "Summary",
        conversationSectionLabel: "Follow-up",
        metaLine: "meta",
        qLabel: "Q",
        aLabel: "A",
    } as never);
    return JSON.stringify(post.mock.calls[0]);
};

describe.each(ERRORS)("%s", (_name, raw, key) => {
    it.each(LOCALES)("has its own sentence in %s", (locale) => {
        const shown = readableAgentError(raw, statesOf(locale));
        expect(shown).toBe(statesOf(locale)[key]);
        if (locale !== "en") expect(shown).not.toBe(statesOf("en")[key]);
    });

    it("reads that way under an answer and in a past conversation", () => {
        const live = render(turn("ja", { answer: "", askError: raw }));
        expect(screen.getByText(statesOf("ja")[key])).toBeTruthy();
        expect(screen.queryByText(raw)).toBeNull();
        live.unmount();
        render(history("ja", "", raw));
        expect(screen.getByText(statesOf("ja")[key])).toBeTruthy();
        expect(screen.queryByText(raw)).toBeNull();
    });

    it("reads that way in a conversation saved as a note", async () => {
        const sent = await savedNote("", raw);
        expect(sent).toContain(statesOf("en")[key]);
        expect(sent).not.toContain(raw);
    });
});

const NOTICES = [
    ["a cut-off answer", CUT_OFF, cutOffIn] as const,
    ...CHECKS.map(
        ([check, key]) =>
            [
                `an answer stopped by the ${check}`,
                stopped(check),
                (locale: Locale) => stoppedIn(locale, key),
            ] as const
    ),
];

describe.each(NOTICES)("%s", (_name, raw, expected) => {
    it.each(LOCALES)("ends with a notice in %s", (locale) => {
        const shown = readableAnswer(`Half an answer${raw}`, statesOf(locale));
        expect(shown).toBe(`Half an answer${expected(locale)}`);
        expect(shown).not.toContain("{");
        if (locale !== "en") expect(expected(locale)).not.toBe(expected("en"));
    });

    it("shows that way under an answer, in a past conversation and in a saved note", async () => {
        const sentence = expected("ja").slice(4, -2);
        const answer = `Half an answer${raw}`;
        const live = render(turn("ja", { answer, askError: null }));
        expect(screen.getByText(`(${sentence})`)).toBeTruthy();
        live.unmount();
        render(history("ja", answer, null));
        expect(screen.getByText(`(${sentence})`)).toBeTruthy();
        const sent = await savedNote(answer, null);
        expect(sent).toContain(expected("en").slice(4, -2));
        expect(sent).not.toContain(raw.slice(4, -2));
    });
});

describe("the answer around a notice", () => {
    it("is copied with the notice as it is shown", () => {
        const writeText = vi.fn(async (_text: string) => {});
        Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText },
        });
        const labels = buildAgentTurnLabels(getMessages("ja"), "spotlight");
        render(turn("ja", { answer: `Half an answer${CUT_OFF}`, askError: null }));
        fireEvent.click(screen.getByTestId("ContentCopyRoundedIcon").closest("button")!);
        expect(labels.states.cutOffNotice).toBe(statesOf("ja").cutOffNotice);
        expect(writeText).toHaveBeenCalledWith(`Half an answer${cutOffIn("ja")}`);
    });

    it("leaves every other answer as it is", () => {
        const states = statesOf("ja");
        for (const own of [
            "",
            "An answer.",
            "*(This reply was cut off.)*",
            `${CUT_OFF.trim()} is what the notice says.`,
        ]) {
            expect(readableAnswer(own, states)).toBe(own);
        }
    });
});
