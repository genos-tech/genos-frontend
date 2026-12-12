/**
 * A project chat scrolls steadily (MIP-3184): its cards are read before their rows mount, a row
 * that measures other than estimated is corrected before it is painted, a card that is still
 * loading is as tall as it will be, and a card renders once as it mounts. jsdom has no layout:
 * the painted positions themselves were measured in a browser (see the pull request). Group and
 * direct chats and threads get the same before-paint correction (MIP-3189).
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MessageBubble } from "../features/chat/components/bubbles/MessageBubble";
import { ThreadMessageBubble } from "../features/chat/components/bubbles/ThreadMessageBubble";
import { MessageListRenderer } from "../features/chat/components/shared/MessageListRenderer";
import { CardPlaceholder } from "../features/chat/taskCards/cardParts";
import { forgetTaskCards, prefetchTaskCards } from "../features/chat/taskCards/taskCardStore";
import {
    cardsToReadAhead,
    useTaskCardReadAhead,
} from "../features/chat/taskCards/useTaskCardReadAhead";

const seen = vi.hoisted(() => ({
    fetch: vi.fn(),
    card: vi.fn(),
    list: vi.fn(),
    underBar: vi.fn(),
}));
vi.mock("../features/chat/components/bubbles/BubbleUnderBar", () => ({
    BubbleUnderBar: (props: { reactions: unknown[] }) => {
        seen.underBar(props.reactions);
        return null;
    },
}));
vi.mock("../features/chat/taskCards/taskCardApi", () => ({ fetchTaskCards: seen.fetch }));
vi.mock("../features/chat/taskCards/TaskMessageCard", () => ({
    TaskMessageCard: () => {
        seen.card();
        return null;
    },
}));
vi.mock("react-virtuoso", () => ({
    Virtuoso: (props: unknown) => {
        seen.list(props);
        return null;
    },
}));
vi.mock("../features/chat/components/shared/ChatLiveAnnouncer", () => ({
    ChatLiveAnnouncer: () => null,
}));
vi.mock("../features/chat/components/shared/ChatSelectionAsk", () => ({
    ChatSelectionAsk: () => null,
}));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));

const who = { accessToken: "tok", userId: "u1" };
const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ taskId: i + 1, tsUpdated: "2026-12-01T00:00:00Z" }));
const asked = () => seen.fetch.mock.calls.map((c) => c[1] as number[]);
const settle = () => vi.advanceTimersByTimeAsync(100);

beforeEach(() => {
    vi.useFakeTimers();
    forgetTaskCards();
    Object.values(seen).forEach((fn) => fn.mockReset());
    seen.fetch.mockImplementation(async (_token, ids: number[]) =>
        ids.map((taskId) => ({ taskId, kind: "task", title: `t${taskId}` }))
    );
});
afterEach(() => vi.useRealTimers());

describe("reading cards ahead", () => {
    it("asks for the whole block the next rows are in", () => {
        expect(cardsToReadAhead(rows(249), { startIndex: 244, endIndex: 248 })).toEqual(
            rows(249).slice(200)
        );
        expect(cardsToReadAhead(rows(249), { startIndex: 220, endIndex: 224 })).toHaveLength(99);
        expect(cardsToReadAhead([], { startIndex: 0, endIndex: 0 })).toEqual([]);
    });

    it("reads a chat of 249 cards in five requests, each card before its row is reached", async () => {
        const messages = rows(249);
        const { result } = renderHook(() =>
            useTaskCardReadAhead({
                chatKey: "c",
                enabled: true,
                landingIndex: 248,
                messages,
                viewerId: "u1",
            })
        );
        await settle();
        for (let top = 244; top >= 0; top -= 2) {
            expect(asked().flat()).toContain(messages[top].taskId);
            result.current({ startIndex: top, endIndex: top + 4 });
            await settle();
        }
        expect(asked()).toHaveLength(5);
        expect(new Set(asked().flat()).size).toBe(249);
        expect(asked().flat()).toHaveLength(249);
    });

    it("looks where the reader is, not where the chat opened, when messages change", async () => {
        const { result, rerender } = renderHook(
            ({ messages }) =>
                useTaskCardReadAhead({
                    chatKey: "c",
                    enabled: true,
                    landingIndex: 248,
                    messages,
                    viewerId: "u1",
                }),
            { initialProps: { messages: rows(249) } }
        );
        await settle();
        result.current({ startIndex: 20, endIndex: 24 });
        await settle();
        seen.fetch.mockClear();
        await vi.advanceTimersByTimeAsync(61_000);
        rerender({ messages: rows(249) });
        await settle();
        expect(asked()).toEqual([rows(50).map((m) => m.taskId)]);
    });

    it("reads nothing for another kind of chat", async () => {
        const { result } = renderHook(() =>
            useTaskCardReadAhead({
                chatKey: "c",
                enabled: false,
                landingIndex: 0,
                messages: rows(9),
                viewerId: "u1",
            })
        );
        result.current({ startIndex: 0, endIndex: 4 });
        await settle();
        expect(asked()).toEqual([]);
    });

    it("reads cards a minute old again together, and never repeats a failed read", async () => {
        prefetchTaskCards(rows(2), who);
        await settle();
        prefetchTaskCards(rows(2), who);
        await settle();
        expect(asked()).toEqual([[1, 2]]);
        await vi.advanceTimersByTimeAsync(61_000);
        vi.spyOn(console, "warn").mockImplementationOnce(() => {});
        seen.fetch.mockRejectedValueOnce(new Error("offline"));
        prefetchTaskCards(rows(2), who);
        await settle();
        prefetchTaskCards(rows(2), who);
        await settle();
        expect(asked()).toEqual([
            [1, 2],
            [1, 2],
        ]);
    });
});

describe("the list", () => {
    const list = (chatType: number, isThread = false) => {
        render(
            <CssVarsProvider>
                <MessageListRenderer
                    {...({
                        chat: { chatId: "c", chatType, threadId: "t", messages: [] },
                        currentChatId: "c",
                        height: 500,
                        isThread,
                        messages: [{ taskId: 1, messageId: 1, sender: {}, tsSent: "2026-12-01" }],
                        myself: { userId: "u1" },
                        onRangeChanged: vi.fn(),
                        useCM: { activityMessages: [] },
                        virtuosoRef: { current: null },
                        visibleRangeRef: { current: { startIndex: 0, endIndex: 0 } },
                    } as unknown as React.ComponentProps<typeof MessageListRenderer>)}
                />
            </CssVarsProvider>
        );
        return seen.list.mock.lastCall?.[0] as Record<string, unknown>;
    };

    // Group and direct chats and threads had the same late correction (MIP-3189).
    it.each([
        ["a direct chat", 1, false],
        ["a group chat", 2, false],
        ["a project chat", 3, false],
        ["a thread", 2, true],
        ["a project thread", 3, true],
    ])("corrects the rows of %s before they are painted", (_, chatType, isThread) => {
        expect(list(chatType, isThread).skipAnimationFrameInResizeObserver).toBe(true);
    });
});

describe("a card", () => {
    it("holds the height of its four lines while it loads", () => {
        const { container } = render(
            <CssVarsProvider>
                <CardPlaceholder label="Loading…" />
            </CssVarsProvider>
        );
        const lines = [...(container.querySelector("[title]")?.children ?? [])];
        // The excerpt, the facts, the tags and the footer, as measured in the browser.
        expect(lines.map((line) => getComputedStyle(line).height)).toEqual([
            "18px",
            "24px",
            "20px",
            "21px",
        ]);
    });

    it.each([[undefined], [[]]])("renders once as it mounts (reactions: %j)", (reactions) => {
        const props = {
            chat: { chatId: "c", chatType: 3, chatName: "Web", messages: [] },
            isFocused: false,
            isSimpleBubble: false,
            message: {
                messageId: 7,
                messageIdWithChatId: "c#7",
                content: [],
                contentText: "Move DNS",
                numReplies: 0,
                reactions,
                sender: { userId: "u2", userName: "Ann" },
                taskId: 5,
                tsSent: "2026-07-20T09:12:00Z",
                tsUpdated: "2026-07-20T09:12:00Z",
            },
            myself: { userId: "u1" },
            socket: null,
            useCM: { flaggedMessages: [] },
            variant: "received",
        } as unknown as React.ComponentProps<typeof MessageBubble>;
        render(
            <CssVarsProvider>
                <MessageBubble {...props} />
            </CssVarsProvider>
        );
        expect(seen.card).toHaveBeenCalledTimes(1);
    });
});

describe("a thread reply", () => {
    // The first call is the render before any effect: what the row is first measured with.
    it("has its reactions in the first render, not only after it mounted", () => {
        const reactions = [{ id: 1, emoji: "👍", sender: { userId: "u2", userName: "Ann" } }];
        const props = {
            currentMessageIndex: 0,
            isFocused: false,
            isSimpleBubble: false,
            message: {
                messageId: 7,
                messageIdWithChatIdAndThreadId: "c#t#7",
                content: [],
                contentText: "Moved",
                reactions,
                sender: { userId: "u2", userName: "Ann" },
                tsSent: "2026-07-20T09:12:00Z",
                tsUpdated: "2026-07-20T09:12:00Z",
            },
            myself: { userId: "u1" },
            socket: null,
            thread: { chatId: "c", chatType: 2, chatName: "Web", threadId: "t", messages: [] },
            useCM: { flaggedMessages: [] },
            variant: "received",
        } as unknown as React.ComponentProps<typeof ThreadMessageBubble>;
        render(
            <CssVarsProvider>
                <ThreadMessageBubble {...props} />
            </CssVarsProvider>
        );
        expect(seen.underBar.mock.calls[0]?.[0]).toEqual(reactions);
    });
});
