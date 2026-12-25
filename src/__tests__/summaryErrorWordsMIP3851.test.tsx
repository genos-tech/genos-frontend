/**
 * MIP-3851: when a model call fails, the person reads a sentence in their language, never the
 * server's "LLM call failed: ..." text.
 */
import { useEffect } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AgentTurn } from "../features/agentQA/AgentTurn";
import { buildAgentTurnLabels } from "../features/agentQA/agentTurnLabels";
import { readableAiError } from "../features/agentQA/readableAiError";
import { NoteAskModal } from "../features/noteAsk/NoteAskModal";
import { useNoteAsk } from "../features/noteAsk/useNoteAsk";
import { HistorySessionDetailView } from "../features/spotlight/SpotlightContent";
import { saveThreadAskAsNote } from "../features/threadAsk/saveThreadAskAsNote";
import { ThreadAskModal } from "../features/threadAsk/ThreadAskModal";
import { useThreadAsk } from "../features/threadAsk/useThreadAsk";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";
import { getMessages, loadLocale } from "../i18n";
import { enFull as en } from "../i18n/locales/en/full";
import { authApi } from "../services/api";
import type { UserProps } from "../types/admin";

vi.mock("../services/api", () => ({ authApi: vi.fn(), nonAuthApi: vi.fn() }));
vi.mock("../features/agentQA", async () => {
    const actual =
        await vi.importActual<typeof import("../features/agentQA")>("../features/agentQA");
    return { ...actual, AgentQAConversation: () => <div />, AgentQAInput: () => <div /> };
});

const RAW = "LLM call failed: RuntimeError";
const EMPTY = "LLM returned an empty summary.";

const fetchMock = vi.fn();
beforeAll(async () => {
    await loadLocale("ja");
});
beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const answerWith = (error: string, status = 503) =>
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error }), { status }));

const inApp = (node: React.ReactNode) =>
    render(
        <CssVarsProvider>
            <UrlLinkModalProvider value={null as never}>{node}</UrlLinkModalProvider>
        </CssVarsProvider>
    );

describe("readableAiError", () => {
    it("replaces a failed model call with the given sentence", () => {
        for (const raw of [RAW, "LLM call failed: ServerError 504 DEADLINE_EXCEEDED", EMPTY]) {
            expect(readableAiError(raw, "Sorry.")).toBe("Sorry.");
        }
    });

    it("leaves every other message as it is", () => {
        for (const own of ["You have no access to this note.", "Note has no content."]) {
            expect(readableAiError(own, "Sorry.")).toBe(own);
        }
    });
});

const NoteHarness = () => {
    const state = useNoteAsk({ accessToken: "tok", teamId: "t1" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => state.open({ noteType: 1, noteId: 7 }), []);
    return <NoteAskModal state={state} onSelectSource={vi.fn()} />;
};

const myself = { userId: "u1", userName: "Me", teamId: "t1" } as UserProps;
const ThreadHarness = () => {
    const state = useThreadAsk({ accessToken: "tok", teamId: "t1" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => state.open({ chatType: 1, chatId: 2, threadId: 3 }), []);
    return (
        <ThreadAskModal
            accessToken="tok"
            chatName="General"
            myself={myself}
            state={state}
            onSelectSource={vi.fn()}
        />
    );
};

describe("a failed summary", () => {
    it.each([
        ["note", <NoteHarness key="n" />, () => en.noteAsk.errors.loadFailed],
        ["thread", <ThreadHarness key="t" />, () => en.threadAsk.errors.loadFailed],
    ])("of a %s says so in the app's words", async (_kind, harness, sentence) => {
        answerWith(RAW);
        inApp(harness);
        expect(await screen.findByText(sentence(), {}, { timeout: 15000 })).toBeTruthy();
        expect(screen.queryByText(/LLM call failed/)).toBeNull();
    });

    it("keeps the server's own refusal", async () => {
        answerWith("You have no access to this note.", 403);
        inApp(<NoteHarness />);
        expect(
            await screen.findByText("You have no access to this note.", {}, { timeout: 15000 })
        ).toBeTruthy();
    });
});

describe("a failed answer", () => {
    it.each(["en", "ja"] as const)("says so in %s", (locale) => {
        const messages = getMessages(locale);
        render(
            <CssVarsProvider>
                <AgentTurn
                    answer=""
                    answerSources={[]}
                    askedQuery="q"
                    askError={RAW}
                    isCurrent={false}
                    labels={buildAgentTurnLabels(messages, "spotlight")}
                    toolEvents={[]}
                    onPreview={vi.fn()}
                />
            </CssVarsProvider>
        );
        expect(screen.getByText(messages.spotlight.states.notAnswered)).toBeTruthy();
        expect(screen.queryByText(/LLM call failed/)).toBeNull();
    });

    it("says so in a past conversation", () => {
        inApp(
            <HistorySessionDetailView
                inset={0}
                isLoading={false}
                layout="bubble"
                ts={en.spotlight}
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
                            error: RAW,
                            started_at: "2026-11-28T10:00:00Z",
                            sources: [],
                        },
                    ],
                }}
                onPreview={vi.fn()}
            />
        );
        expect(screen.getByText(en.spotlight.states.notAnswered)).toBeTruthy();
        expect(screen.queryByText(/LLM call failed/)).toBeNull();
    });

    it("says so in a conversation saved as a note", async () => {
        const post = vi.fn(async (_url: string, _body: unknown) => ({ data: { noteId: 5 } }));
        vi.mocked(authApi).mockReturnValue({ post } as never);
        await saveThreadAskAsNote({
            accessToken: "tok",
            teamId: "t1",
            myself,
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
                    askError: RAW,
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
        expect(sent).toContain(getMessages("en").spotlight.states.notAnswered);
        expect(sent).not.toContain("LLM call failed");
    });
});
