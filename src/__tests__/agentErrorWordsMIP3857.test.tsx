/**
 * MIP-3857: the assistant's error states read as sentences in the person's language, and a crash
 * keeps its reference code.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { AgentTurn } from "../features/agentQA/AgentTurn";
import { buildAgentTurnLabels } from "../features/agentQA/agentTurnLabels";
import { readableAgentError } from "../features/agentQA/readableAiError";
import { HistorySessionDetailView } from "../features/spotlight/SpotlightContent";
import { saveThreadAskAsNote } from "../features/threadAsk/saveThreadAskAsNote";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";
import { getMessages, loadLocale, type Locale } from "../i18n";
import { authApi } from "../services/api";

vi.mock("../services/api", () => ({ authApi: vi.fn(), nonAuthApi: vi.fn() }));

const LOCALES: Locale[] = ["en", "ja", "zh", "es", "fr", "hi", "ar"];
const REF = "3f9c2a7b1d4e5f60";
const CASES = [
    ["a crash", `Agent crashed (ref ${REF}).`, "agentCrashed"],
    ["an empty response", "Model returned an empty response.", "emptyResponse"],
    ["the step limit", "Agent did not reach a final answer in 12 steps.", "stepLimit"],
] as const;

const sentenceFor = (locale: Locale, key: (typeof CASES)[number][2]) =>
    getMessages(locale).spotlight.states[key].replace("{ref}", REF);

beforeAll(async () => {
    await Promise.all(LOCALES.map((locale) => loadLocale(locale)));
});

describe.each(CASES)("%s", (_name, raw, key) => {
    it.each(LOCALES)("has its own sentence in %s", (locale) => {
        const shown = readableAgentError(raw, getMessages(locale).spotlight.states);
        expect(shown).toBe(sentenceFor(locale, key));
        expect(shown).not.toContain("{");
        if (locale !== "en") expect(shown).not.toBe(sentenceFor("en", key));
        if (key === "agentCrashed") expect(shown).toContain(REF);
    });

    it("reads that way under an answer", () => {
        const messages = getMessages("ja");
        render(
            <CssVarsProvider>
                <AgentTurn
                    answer=""
                    answerSources={[]}
                    askedQuery="q"
                    askError={raw}
                    isCurrent={false}
                    labels={buildAgentTurnLabels(messages, "spotlight")}
                    toolEvents={[]}
                    onPreview={vi.fn()}
                />
            </CssVarsProvider>
        );
        expect(screen.getByText(sentenceFor("ja", key))).toBeTruthy();
        expect(screen.queryByText(raw)).toBeNull();
    });

    it("reads that way in a past conversation", () => {
        render(
            <CssVarsProvider>
                <UrlLinkModalProvider value={null as never}>
                    <HistorySessionDetailView
                        inset={0}
                        isLoading={false}
                        layout="bubble"
                        ts={getMessages("ja").spotlight}
                        detail={{
                            session_id: "s1",
                            created_at: "2026-11-28T10:00:00Z",
                            last_active_at: "2026-11-28T10:00:00Z",
                            turns: [
                                {
                                    run_id: "r1",
                                    query: "q",
                                    answer: "",
                                    status: "error",
                                    error: raw,
                                    started_at: "2026-11-28T10:00:00Z",
                                    sources: [],
                                },
                            ],
                        }}
                        onPreview={vi.fn()}
                    />
                </UrlLinkModalProvider>
            </CssVarsProvider>
        );
        expect(screen.getByText(sentenceFor("ja", key))).toBeTruthy();
        expect(screen.queryByText(raw)).toBeNull();
    });

    it("reads that way in a conversation saved as a note", async () => {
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
            turns: [
                {
                    id: "1",
                    askedQuery: "q",
                    answer: "",
                    answerSources: [],
                    askError: raw,
                    toolEvents: [],
                },
            ],
            summarySectionLabel: "Summary",
            conversationSectionLabel: "Follow-up",
            metaLine: "meta",
            qLabel: "Q",
            aLabel: "A",
        } as never);
        const sent = JSON.stringify(post.mock.calls[0]);
        expect(sent).toContain(sentenceFor("en", key));
        expect(sent).not.toContain(raw);
    });
});

describe("readableAgentError", () => {
    const states = getMessages("en").spotlight.states;

    it("replaces a failed model call with the general sentence", () => {
        expect(readableAgentError("LLM call failed: RuntimeError", states)).toBe(
            states.notAnswered
        );
    });

    it("leaves every other message as it is", () => {
        for (const own of [
            "You have no access to this note.",
            "The AI model stopped without giving an answer.",
        ]) {
            expect(readableAgentError(own, states)).toBe(own);
        }
    });
});
