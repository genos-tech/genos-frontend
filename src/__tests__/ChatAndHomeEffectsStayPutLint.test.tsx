/**
 * Four effects that run on one trigger and only READ the rest (a picked emoji, the search box
 * starting to load, the task home mounting). A new object for what they read must not run them
 * again, and the next run must see the new value.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MessageBubble } from "../features/chat/components/bubbles/MessageBubble";
import { ThreadMessageBubble } from "../features/chat/components/bubbles/ThreadMessageBubble";
import { ChatSearch } from "../features/chat/components/sidebar/ChatSearch";
import { useTaskHomeData } from "../features/tasks/components/dashboard/useTaskHomeData";

const calls = vi.hoisted(() => ({
    token: "tok-1",
    react: vi.fn(() => Promise.resolve()),
    unreact: vi.fn(() => Promise.resolve()),
    loadSearchList: vi.fn((..._args: unknown[]) => new Promise<never[]>(() => {})),
}));

vi.mock("../services/channel/channelService", () => ({
    channelService: { react: calls.react, unreact: calls.unreact },
}));
vi.mock("../features/chat/services/loadChatSearchList", () => ({
    loadSearchList: calls.loadSearchList,
}));
vi.mock("../components/messageBody/MessageBody", () => ({ MessageBody: () => <div /> }));
vi.mock("../features/chat/components/bubbles/BubbleUnderBar", () => ({
    BubbleUnderBar: (p: { setShowEmojiPicker: (v: boolean) => void }) => (
        <button onClick={() => p.setShowEmojiPicker(true)}>open picker</button>
    ),
}));
vi.mock("../features/chat/components/bubbles/BubbleUserName", () => ({
    BubbleUserName: () => null,
}));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({
    EmojiPicker: (p: { setSelectedEmoji: (v: string) => void }) => (
        <button onClick={() => p.setSelectedEmoji("👍")}>pick</button>
    ),
}));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => <div /> }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: calls.token }) }));
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ setStyle: () => {}, style: "compact" }),
}));
vi.mock("../features/today/briefingToday", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../features/today/briefingToday")>()),
    loadBriefingToday: vi.fn().mockResolvedValue({ status: "unavailable" }),
}));
vi.mock("../features/tasks/services/loadTeamTasks", () => ({
    loadTeamTasks: vi.fn().mockResolvedValue([]),
}));

beforeEach(() => {
    calls.token = "tok-1";
    calls.react.mockClear();
    calls.unreact.mockClear();
    calls.loadSearchList.mockClear();
});
afterEach(cleanup);

// u9 has already reacted with 👍: for u9 picking it again removes it, for anyone else it adds.
const message = {
    messageId: 7,
    messageIdWithChatId: "ch#7",
    messageIdWithChatIdAndThreadId: "ch#t#7",
    chatId: "ch",
    content: [{ type: "paragraph", content: [{ type: "text", text: "hi", styles: {} }] }],
    numReplies: 0,
    taskId: null,
    reactions: [{ id: 1, emoji: "👍", sender: { userId: "u9" }, tsSent: "" }],
    sender: { userId: "u2", userName: "Ann", isSystemUser: false },
    tsSent: "2026-07-20T09:12:00Z",
    tsUpdated: "2026-07-20T09:12:00Z",
};
const stores = {
    message: message as never,
    setMyself: vi.fn(),
    setEditTargetMessage: vi.fn(),
    setIsInEdit: vi.fn(),
    setTodoFromMessageBubble: vi.fn(),
    socket: null,
    useCM: {
        flaggedMessages: [],
        setFlaggedMessages: vi.fn(),
        setCurrentMainChat: vi.fn(),
        setCurrentThreadChat: vi.fn(),
    } as never,
    useTEM: {} as never,
    useUISM: {} as never,
    usePM: {} as never,
    useTM: {} as never,
    variant: "received" as const,
    isFocused: false as const,
    isSimpleBubble: false,
};

const bubbles = {
    MessageBubble: (userId: string) => (
        <MessageBubble
            {...stores}
            chat={{ chatId: "ch", chatType: 1, chatName: "Ann", messages: [] } as never}
            myself={{ userId, teamId: "t1" } as never}
        />
    ),
    ThreadMessageBubble: (userId: string) => (
        <ThreadMessageBubble
            {...stores}
            currentMessageIndex={0}
            myself={{ userId, teamId: "t1" } as never}
            setTargetMessageIndex={vi.fn()}
            thread={{ chatId: "ch", threadId: "t", chatType: 3, messages: [] } as never}
        />
    ),
};

describe.each(Object.entries(bubbles))("%s reaction effect", (_name, bubble) => {
    const ui = (userId: string) => (
        <MemoryRouter>
            <CssVarsProvider>{bubble(userId)}</CssVarsProvider>
        </MemoryRouter>
    );
    const pick = () => {
        fireEvent.click(screen.getByText("open picker"));
        fireEvent.click(screen.getByText("pick"));
    };

    it("sends once per pick, as whoever is signed in at the pick", () => {
        const { rerender } = render(ui("u1"));
        rerender(ui("u9"));
        expect(calls.react).not.toHaveBeenCalled();
        expect(calls.unreact).not.toHaveBeenCalled();

        pick();
        expect(calls.unreact).toHaveBeenCalledTimes(1);
        expect(calls.react).not.toHaveBeenCalled();

        rerender(ui("u1"));
        expect(calls.unreact).toHaveBeenCalledTimes(1);
        expect(calls.react).not.toHaveBeenCalled();
    });
});

describe("chat search load effect", () => {
    const ui = (open: boolean) => (
        <CssVarsProvider>
            <ChatSearch
                myself={{ userId: "u1", teamId: "t1" } as never}
                openSearchBox={open}
                setMyself={vi.fn()}
                setOpenJoinGM={vi.fn()}
                setOpenSearchBox={vi.fn()}
                socket={null}
                useCM={{} as never}
                useTEM={{} as never}
                useUISM={{} as never}
            />
        </CssVarsProvider>
    );

    it("loads once per opening, with the token of that moment", async () => {
        const { rerender } = render(ui(true));
        await act(async () => {});
        expect(calls.loadSearchList).toHaveBeenCalledTimes(1);

        calls.token = "tok-2";
        rerender(ui(true));
        expect(calls.loadSearchList).toHaveBeenCalledTimes(1);

        rerender(ui(false));
        rerender(ui(true));
        expect(calls.loadSearchList).toHaveBeenCalledTimes(2);
        expect(calls.loadSearchList.mock.calls[1][1]).toBe("tok-2");
    });
});

describe("task home first load", () => {
    const props = (projectId: number, fetchProjectTasks: () => void) =>
        ({
            myself: { userId: "me", teamId: "team1" },
            useTM: { allTasks: [], fetchProjectTasks, ensureProjectStatuses: vi.fn() },
            usePM: { currentProject: { projectId, projectTags: [] }, teamProjects: [] },
            useSM: { projectSprints: {}, currentSprint: null, projectMilestones: {} },
            useCM: { allChats: [] },
        }) as never;

    it("fetches the open project once, on mount only", () => {
        const first = vi.fn();
        const second = vi.fn();
        const { rerender } = renderHook((p) => useTaskHomeData(p), {
            initialProps: props(42, first),
            wrapper: ({ children }) => (
                <MemoryRouter>
                    <CssVarsProvider>{children}</CssVarsProvider>
                </MemoryRouter>
            ),
        });
        expect(first.mock.calls).toEqual([[42]]);

        rerender(props(43, second));
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).not.toHaveBeenCalled();
    });
});
