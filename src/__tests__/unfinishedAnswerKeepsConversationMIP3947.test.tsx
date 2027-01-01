/**
 * The conversation of an answer is known from its first byte (`X-Genos-Session`, MIP-3947), so a
 * first answer that is stopped, breaks off or fails still has one, and the next question goes on
 * in it.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useAgentQA } from "../features/agentQA";
import { EMPTY_ASK_STATE } from "../features/agentQA/types";
import { SpotlightContent } from "../features/spotlight/SpotlightContent";

/** One answer the test writes line by line, as the server would. */
function answer(sessionId: string | null) {
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (stream = c) });
    const response = {
        ok: true,
        status: 200,
        headers: new Headers(sessionId ? { "X-Genos-Session": sessionId } : {}),
        body,
    } as unknown as Response;
    return {
        response,
        send: (line: string) => stream.enqueue(new TextEncoder().encode(line)),
        breakOff: () => stream.error(new Error("connection lost")),
        end: () => stream.close(),
    };
}

const serve = (...answers: ReturnType<typeof answer>[]) => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
        const next = answers.shift()!;
        init.signal?.addEventListener("abort", () => {
            next.breakOff();
        });
        return next.response;
    });
    vi.stubGlobal("fetch", fetchMock);
    return {
        sent: (call: number) => JSON.parse(String(fetchMock.mock.calls[call][1].body)),
    };
};

const mount = () => renderHook(() => useAgentQA({ accessToken: "tok", teamId: "team-1" }));

const ask = async (result: ReturnType<typeof mount>["result"], question: string) => {
    act(() => {
        result.current.onAsk(question);
    });
    await act(async () => {});
};

afterEach(() => vi.unstubAllGlobals());

describe("a first answer that has no end", () => {
    const endings: [string, (a: ReturnType<typeof answer>) => void][] = [
        ["breaks off", (a) => a.breakOff()],
        ["ends without a last event", (a) => a.end()],
        ["fails", (a) => a.send('{"type":"error","message":"The agent stopped."}\n')],
    ];

    it.each(endings)("keeps its conversation when it %s", async (_, finish) => {
        const first = answer("sess-1");
        const server = serve(first, answer("sess-1"));
        const { result } = mount();
        await ask(result, "What is open?");
        await act(async () => finish(first));
        await waitFor(() => expect(result.current.ask.isStreaming).toBe(false));
        expect(result.current.sessionId).toBe("sess-1");
        await ask(result, "And who has it?");
        expect(server.sent(1).session_id).toBe("sess-1");
    });

    it.each([
        ["before any text", ""],
        ["with some text", '{"type":"answer_delta","text":"Two tasks"}\n'],
    ])("keeps its conversation when it is stopped %s", async (_, line) => {
        const first = answer("sess-1");
        const server = serve(first, answer("sess-1"));
        const { result } = mount();
        await ask(result, "What is open?");
        if (line) await act(async () => first.send(line));
        await act(async () => result.current.onCancel());
        expect(result.current.sessionId).toBe("sess-1");
        await ask(result, "And who has it?");
        expect(server.sent(1).session_id).toBe("sess-1");
    });

    it("says nothing about a conversation when the server names none", async () => {
        const first = answer(null);
        serve(first);
        const { result } = mount();
        await ask(result, "What is open?");
        await act(async () => result.current.onCancel());
        expect(result.current.sessionId).toBeNull();
    });
});

describe("a conversation with nothing on the screen", () => {
    it("leaves the page in search", () => {
        const noop = vi.fn();
        render(
            <CssVarsProvider>
                <SpotlightContent
                    ask={{ ...EMPTY_ASK_STATE, sessionId: "sess-1" }}
                    backToHistoryList={noop}
                    closeHistory={noop}
                    error={null}
                    filterServices={[]}
                    historyDetail={null}
                    historyIsLoading={false}
                    historyLoadFailed={false}
                    historyMode="closed"
                    historySessions={[]}
                    isLoading={false}
                    openHistory={noop}
                    query=""
                    results={[]}
                    turns={[]}
                    variant="page"
                    viewHistorySession={noop}
                    aiAnswersEnabled
                    onApprove={noop}
                    onAsk={noop}
                    onCancel={noop}
                    onNewConversation={noop}
                    onOpenSettings={noop}
                    onPreview={noop}
                    onQueryChange={noop}
                    onReject={noop}
                    onSelect={noop}
                    onToggleFilterService={noop}
                    onUndo={noop}
                />
            </CssVarsProvider>
        );
        expect(screen.queryByText("Back to search")).toBeNull();
    });
});
