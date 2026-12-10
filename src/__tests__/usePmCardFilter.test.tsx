import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
    __resetPmCardFilterCache,
    useChatProjectId,
    usePmCardFilter,
} from "../features/chat/hooks/usePmCardFilter";
import { CardFacet, readStoredState, writeStoredState } from "../features/chat/utils/pmCardFilter";
import type { ChatProps, MessageProps } from "../types/chat";

/** The project chat's card filter as a hook: what the pane gets, and when it asks for more. */

const fetchCardFacets = vi.fn<(channelId: string) => Promise<CardFacet[]>>();
// What the channel store knows: a channel's project, whatever the chat object carries.
const channels = vi.hoisted(() => ({ value: new Map<string, { projectId: number | null }>() }));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        fetchCardFacets: (id: string) => fetchCardFacets(id),
        subscribe: () => () => undefined,
        getSnapshot: () => ({ channels: channels.value }),
    },
}));

const facet = (taskId: number, over: Partial<CardFacet> = {}): CardFacet => ({
    taskId,
    isMilestone: false,
    status: "Open",
    customStatusId: null,
    effectiveStatus: "Open",
    priority: "Normal",
    effortLevel: null,
    tags: [],
    milestoneId: null,
    sprintId: null,
    assigneeIds: [],
    dueDate: null,
    mine: [],
    ...over,
});

const card = (taskId: number | null, over: Partial<MessageProps> = {}): MessageProps =>
    ({
        taskId,
        messageIdWithChatId: `m${taskId}`,
        tsUpdated: "2026-12-10T00:00:00Z",
        numReplies: 0,
        taskStatus: "Open",
        ...over,
    }) as unknown as MessageProps;

const chatOf = (messages: MessageProps[], over: Partial<ChatProps> = {}): ChatProps =>
    ({
        chatType: 3,
        chatId: "chan-1",
        project: { projectId: 5 },
        messages,
        ...over,
    }) as unknown as ChatProps;

const CARDS = [card(1), card(2), card(3)];
const FACTS = [
    facet(1, { mine: ["assignee"] }),
    facet(2, { mine: [] }),
    facet(3, { mine: ["reporter"], effectiveStatus: "Closed" }),
];

const mount = (chat: ChatProps | null) =>
    renderHook(
        ({ c }) => usePmCardFilter({ chat: c, projectId: useChatProjectId(c), statusRows: [] }),
        { initialProps: { c: chat } }
    );

const ids = (messages: readonly MessageProps[]) => messages.map((m) => m.taskId);

beforeEach(() => {
    window.localStorage.clear();
    channels.value = new Map();
    __resetPmCardFilterCache();
    fetchCardFacets.mockReset();
    fetchCardFacets.mockResolvedValue(FACTS);
});

describe("when the filter does not apply", () => {
    it("a chat that is not a project chat is returned as it is, and nothing is read", () => {
        const dm = chatOf(CARDS, { chatType: 1 });
        const { result } = mount(dm);
        expect(result.current.enabled).toBe(false);
        expect(result.current.viewChat).toBe(dm);
        expect(fetchCardFacets).not.toHaveBeenCalled();
    });

    it("a project chat that has no project, and whose channel is not known either, is returned as it is", () => {
        const chat = chatOf(CARDS, { project: undefined });
        const { result } = mount(chat);
        expect(result.current.enabled).toBe(false);
        expect(result.current.viewChat).toBe(chat);
    });

    it("finds the project on the channel when the chat was built without it (a cold load from a URL)", async () => {
        // Seen in a real browser: the chat opened from a URL had no `project`, so a saved filter
        // never came back after a reload. The channel always knows.
        channels.value = new Map([["chan-1", { projectId: 5 }]]);
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result } = mount(chatOf(CARDS, { project: undefined }));
        expect(result.current.enabled).toBe(true);
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(ids(result.current.viewMessages)).toEqual([1, 3]);
    });

    it("the chat's own project wins over the channel's", () => {
        channels.value = new Map([["chan-1", { projectId: 9 }]]);
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result } = mount(chatOf(CARDS));
        expect(result.current.narrowing).toBe(true); // project 5's choice, not project 9's
    });

    it("no chat at all does not break", () => {
        const { result } = mount(null);
        expect(result.current.enabled).toBe(false);
    });
});

describe("All tasks", () => {
    it("costs nothing: no read, and the chat untouched", () => {
        const chat = chatOf(CARDS);
        const { result } = mount(chat);
        expect(result.current.enabled).toBe(true);
        expect(result.current.narrowing).toBe(false);
        expect(result.current.viewChat).toBe(chat);
        expect(result.current.viewKey).toBe("");
        expect(fetchCardFacets).not.toHaveBeenCalled();
    });
});

describe("a filter in force", () => {
    it("shows an empty list until the first facts arrive, then only what passes", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        let resolve!: (v: CardFacet[]) => void;
        fetchCardFacets.mockReturnValue(new Promise((r) => (resolve = r)));
        const chat = chatOf(CARDS);
        const { result } = mount(chat);

        expect(result.current.narrowing).toBe(true);
        expect(result.current.loading).toBe(true);
        expect(result.current.filtering).toBe(false);
        expect(ids(result.current.viewMessages)).toEqual([]);
        expect(ids(result.current.viewChat.messages as MessageProps[])).toEqual([]);
        expect(result.current.shown).toBe(0);
        expect(result.current.total).toBe(3);

        await act(async () => resolve(FACTS));

        expect(result.current.loading).toBe(false);
        expect(result.current.filtering).toBe(true);
        expect(ids(result.current.viewMessages)).toEqual([1, 3]);
        expect(ids(result.current.viewChat.messages as MessageProps[])).toEqual([1, 3]);
        expect(result.current.shown).toBe(2);
        expect(result.current.fullMessages).toBe(chat.messages);
        expect(fetchCardFacets).toHaveBeenCalledWith("chan-1");
    });

    it("keeps the chat's other fields on the view", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result } = mount(chatOf(CARDS, { moveToSpecificIndex: undefined }));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(result.current.viewChat.chatId).toBe("chan-1");
        expect(result.current.viewChat.chatType).toBe(3);
        expect((result.current.viewChat as ChatProps).project?.projectId).toBe(5);
    });

    it("a message with no task is not shown while filtering", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result } = mount(chatOf([card(1), card(null), card(2)]));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(ids(result.current.viewMessages)).toEqual([1]);
    });

    it("choosing a preset stores it for this project and reads the facts", async () => {
        const { result } = mount(chatOf(CARDS));
        act(() => result.current.setState({ kind: "preset", preset: "open" }));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(ids(result.current.viewMessages)).toEqual([1, 2]); // 3 reads as Closed
        expect(readStoredState(5)).toEqual({ kind: "preset", preset: "open" });
        expect(readStoredState(6)).toEqual({ kind: "preset", preset: "all" });
    });

    it("choosing All tasks again returns the chat untouched and forgets the choice", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const chat = chatOf(CARDS);
        const { result } = mount(chat);
        await waitFor(() => expect(result.current.filtering).toBe(true));
        act(() => result.current.setState({ kind: "preset", preset: "all" }));
        expect(result.current.viewChat).toBe(chat);
        expect(result.current.viewKey).toBe("");
        expect(window.localStorage.length).toBe(0);
    });

    it("reads each project's own choice when the chat changes", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result, rerender } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        rerender({ c: chatOf(CARDS, { chatId: "chan-2", project: { projectId: 6 } as never }) });
        expect(result.current.state).toEqual({ kind: "preset", preset: "all" });
        expect(result.current.narrowing).toBe(false);
    });

    it("the view's key changes when the facts do, so a position is never read against old ones", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        const first = result.current.viewKey;
        expect(first).not.toBe("");
        act(() => result.current.retry());
        await waitFor(() => expect(result.current.viewKey).not.toBe(first));
    });
});

describe("fails open", () => {
    it("a failed read shows every card and says so, and Try again reads again", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        fetchCardFacets.mockRejectedValueOnce(new Error("down"));
        const chat = chatOf(CARDS);
        const { result } = mount(chat);
        await waitFor(() => expect(result.current.failed).toBe(true));
        expect(result.current.filtering).toBe(false);
        expect(result.current.loading).toBe(false);
        expect(result.current.viewChat).toBe(chat);

        act(() => result.current.retry());
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(result.current.failed).toBe(false);
        expect(ids(result.current.viewMessages)).toEqual([1, 3]);
    });

    it("a refresh that fails keeps the facts it has", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        fetchCardFacets.mockRejectedValueOnce(new Error("down"));
        act(() => result.current.retry());
        await waitFor(() => expect(fetchCardFacets).toHaveBeenCalledTimes(2));
        expect(result.current.filtering).toBe(true);
        expect(result.current.failed).toBe(false);
        expect(ids(result.current.viewMessages)).toEqual([1, 3]);
    });
});

describe("the facts", () => {
    it("are reused when the chat is opened again, at once, without a blank list", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const first = mount(chatOf(CARDS));
        await waitFor(() => expect(first.result.current.filtering).toBe(true));
        first.unmount();
        fetchCardFacets.mockClear();

        const second = mount(chatOf(CARDS));
        expect(second.result.current.loading).toBe(false);
        expect(second.result.current.filtering).toBe(true);
        expect(ids(second.result.current.viewMessages)).toEqual([1, 3]);
        // They are fresh, so they are not read again.
        expect(fetchCardFacets).not.toHaveBeenCalled();
    });

    it("are read again when they have gone stale", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const first = mount(chatOf(CARDS));
        await waitFor(() => expect(first.result.current.filtering).toBe(true));
        first.unmount();
        fetchCardFacets.mockClear();

        const realNow = Date.now;
        vi.spyOn(Date, "now").mockImplementation(() => realNow() + 60_000);
        const second = mount(chatOf(CARDS));
        // Shown at once from what is held, then refreshed.
        expect(second.result.current.filtering).toBe(true);
        await waitFor(() => expect(fetchCardFacets).toHaveBeenCalledTimes(1));
        vi.restoreAllMocks();
    });

    it("are read again when a card changes", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result, rerender } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(fetchCardFacets).toHaveBeenCalledTimes(1);

        // A new comment moves the card's count: that is how a task becomes mine.
        fetchCardFacets.mockResolvedValue([
            facet(1, { mine: ["assignee"] }),
            facet(2, { mine: ["commenter"] }),
            facet(3, { mine: [] }),
        ]);
        rerender({ c: chatOf([card(1), card(2, { numReplies: 1 }), card(3)]) });
        await waitFor(() => expect(fetchCardFacets).toHaveBeenCalledTimes(2), { timeout: 2000 });
        await waitFor(() => expect(ids(result.current.viewMessages)).toEqual([1, 2]));
    });

    it("are not read again when only the messages' identity changes", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result, rerender } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        rerender({ c: chatOf([...CARDS]) });
        await new Promise((r) => setTimeout(r, 600));
        expect(fetchCardFacets).toHaveBeenCalledTimes(1);
    });

    it("an answer for a chat that is no longer open is dropped", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        writeStoredState(6, { kind: "preset", preset: "mine" });
        let resolveOld!: (v: CardFacet[]) => void;
        fetchCardFacets.mockReturnValueOnce(new Promise((r) => (resolveOld = r)));
        fetchCardFacets.mockResolvedValueOnce([
            facet(1, { mine: ["assignee"] }),
            facet(2, { mine: [] }),
        ]);
        const { result, rerender } = mount(chatOf(CARDS));
        rerender({
            c: chatOf([card(1), card(2)], {
                chatId: "chan-2",
                project: { projectId: 6 } as never,
            }),
        });
        await waitFor(() => expect(result.current.filtering).toBe(true));
        // The first chat's late answer says everything is mine; it must not reach this chat.
        await act(async () =>
            resolveOld(FACTS.map((f) => ({ ...f, mine: ["assignee" as const] })))
        );
        expect(ids(result.current.viewMessages)).toEqual([1]);
    });
});

describe("a card opened on purpose", () => {
    it("pauses the filter when the card is hidden by it, and shows every card", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result, rerender } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(ids(result.current.viewMessages)).toEqual([1, 3]);

        // A notification for task 2's card, which "mine" hides.
        rerender({ c: chatOf(CARDS, { moveToSpecificIndex: "m2" }) });
        await waitFor(() => expect(result.current.paused).toBe(true));
        expect(result.current.narrowing).toBe(false);
        expect(ids(result.current.viewMessages)).toEqual([1, 2, 3]);
        // The choice itself is kept.
        expect(readStoredState(5)).toEqual({ kind: "preset", preset: "mine" });
    });

    it("leaves the filter alone for a card it shows, and for one the chat does not hold", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result, rerender } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        rerender({ c: chatOf(CARDS, { moveToSpecificIndex: "m1" }) });
        rerender({ c: chatOf(CARDS, { moveToSpecificIndex: "m99" }) });
        expect(result.current.paused).toBe(false);
        expect(result.current.filtering).toBe(true);
    });

    it("turning the filter back on keeps it on for the same jump, and a new jump pauses it again", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result, rerender } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        rerender({ c: chatOf(CARDS, { moveToSpecificIndex: "m2" }) });
        await waitFor(() => expect(result.current.paused).toBe(true));

        act(() => result.current.resume());
        await waitFor(() => expect(result.current.filtering).toBe(true));
        expect(result.current.paused).toBe(false);
        expect(ids(result.current.viewMessages)).toEqual([1, 3]);

        // The same card asked for again (the nonce) is a new jump.
        rerender({ c: chatOf(CARDS, { moveToSpecificIndex: "m2", jumpNonce: 1 }) });
        await waitFor(() => expect(result.current.paused).toBe(true));
    });

    it("choosing a filter ends a pause", async () => {
        writeStoredState(5, { kind: "preset", preset: "mine" });
        const { result, rerender } = mount(chatOf(CARDS));
        await waitFor(() => expect(result.current.filtering).toBe(true));
        rerender({ c: chatOf(CARDS, { moveToSpecificIndex: "m2" }) });
        await waitFor(() => expect(result.current.paused).toBe(true));
        act(() => result.current.setState({ kind: "preset", preset: "open" }));
        expect(result.current.paused).toBe(false);
    });
});
