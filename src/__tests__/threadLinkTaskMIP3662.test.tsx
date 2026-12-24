/**
 * MIP-3662: a link to a thread selects the task the thread names. In a DM or group chat that
 * task is on its card reply, not on the first message.
 */
import type { ReactNode } from "react";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ModalChatView } from "../components/modals/views/ModalChatView";
import { useChatRouting } from "../features/chat/hooks/useChatRouting";
import type { ChatManagementState } from "../hooks/chats/useChatManagement";

const CHAT = "11111111-1111-4111-8111-111111111111";
const ROOT = "22222222-2222-4222-8222-222222222222";
const CARD = "33333333-3333-4333-8333-333333333333";

const channel = vi.hoisted(() => ({
    cached: [] as unknown[],
    server: [] as unknown[],
}));

vi.mock("../services/channel/channelService", () => ({
    channelService: {
        getSnapshot: () => ({
            flagByMessageId: new Map(),
            messagesByChannel: new Map([["11111111-1111-4111-8111-111111111111", channel.cached]]),
        }),
        syncChannel: vi.fn(async () => {
            channel.cached = channel.server;
        }),
    },
}));
vi.mock("../features/chat/utils/channelIdResolvers", () => ({
    resolveV3MessageUuid: () => null,
    resolveV3ThreadRootUuid: () => "22222222-2222-4222-8222-222222222222",
}));
vi.mock("../features/chat/services/loadV3SpecificMessages", () => ({
    loadV3SpecificMessages: vi.fn(async () => [{ messageId: 1, messageIdWithChatId: "m" }]),
    readV3CachedMessages: () => [],
}));
vi.mock("../features/chat/MainChatPane", () => ({ MessagesPane: () => null }));
vi.mock("../features/chat/ThreadChatPane", () => ({
    ThreadPane: ({ useCM }: { useCM: ChatManagementState }) => (
        <div data-testid="thread-task">
            {`${useCM.currentThreadChat?.taskExist} ${useCM.currentThreadChat?.taskId}`}
        </div>
    ),
}));
vi.mock("../features/chat/context/ChatContext", () => ({
    ChatProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const message = (id: string, seq: number, over: object = {}) => ({
    body: [],
    bodyText: "",
    id,
    metadata: {},
    reactions: [],
    seq,
    taskId: null,
    tsSent: `2026-12-24T00:00:0${seq}Z`,
    ...over,
});
const root = message(ROOT, 1);
const reply = { isThreadReply: true, parentId: ROOT, threadRootId: ROOT };
const plainReply = message("44444444-4444-4444-8444-444444444444", 2, reply);
const card = message(CARD, 3, { ...reply, taskId: 11 });

const followThreadLink = (chatType: "dm" | "gm") => {
    const setCurrentPreviewTaskId = vi.fn();
    const setCurrentThreadChat = vi.fn();
    const chat = { chatId: CHAT, chatType: chatType === "dm" ? 1 : 2 };
    const useCM = {
        allChats: [chat],
        currentChatPaneType: chat.chatType,
        currentMainChat: chat,
        currentThreadChat: undefined,
        isThreadVisible: false,
        notMoveChatPaneType: false,
        setCurrentChatPaneType: vi.fn(),
        setCurrentMainChat: vi.fn(),
        setCurrentThreadChat,
        setIsThreadVisible: vi.fn(),
        setNotMoveChatPaneType: vi.fn(),
    };
    renderHook(
        () =>
            useChatRouting({
                useCM: useCM as never,
                useTM: { setCurrentPreviewTaskId } as never,
                myself: { userId: "u1", teamId: "t1" } as never,
                isActiveRoute: true,
            }),
        {
            wrapper: ({ children }: { children: ReactNode }) => (
                <MemoryRouter initialEntries={[`/workspace/chat/${chatType}/${CHAT}/thread/1`]}>
                    {children}
                </MemoryRouter>
            ),
        }
    );
    return { setCurrentPreviewTaskId, setCurrentThreadChat };
};

beforeEach(() => {
    channel.cached = [];
    channel.server = [];
});

describe("a thread link selects the thread's task (MIP-3662)", () => {
    it.each(["dm", "gm"] as const)("%s: a thread already on screen's cache", async (chatType) => {
        channel.cached = channel.server = [root, plainReply, card];

        const { setCurrentPreviewTaskId, setCurrentThreadChat } = followThreadLink(chatType);

        expect(setCurrentPreviewTaskId).toHaveBeenCalledWith(11, undefined);
        await waitFor(() =>
            expect(setCurrentThreadChat).toHaveBeenCalledWith(
                expect.objectContaining({ taskExist: true, taskId: 11 })
            )
        );
    });

    it("a thread not loaded yet", async () => {
        channel.server = [root, plainReply, card];

        const { setCurrentPreviewTaskId } = followThreadLink("dm");

        await waitFor(() => expect(setCurrentPreviewTaskId).toHaveBeenCalledWith(11, undefined));
    });

    it("a thread with no task selects nothing", async () => {
        channel.cached = channel.server = [root, plainReply];

        const { setCurrentPreviewTaskId, setCurrentThreadChat } = followThreadLink("dm");

        await waitFor(() =>
            expect(setCurrentThreadChat).toHaveBeenCalledWith(
                expect.objectContaining({ taskId: null })
            )
        );
        expect(setCurrentPreviewTaskId).not.toHaveBeenCalled();
    });

    it("the link preview's thread names the same task", async () => {
        channel.cached = channel.server = [root, plainReply, card];

        render(
            <ModalChatView
                accessToken="token"
                myself={{ teamId: "t1", userId: "u1" } as never}
                setMyself={vi.fn()}
                socket={null}
                useNM={{} as never}
                usePM={{} as never}
                useTEM={{} as never}
                useTM={{} as never}
                useUISM={{} as never}
                target={{
                    chatId: CHAT as unknown as number,
                    chatType: 1,
                    kind: "chatThread",
                    threadId: ROOT as unknown as number,
                }}
                useCM={
                    { allChats: [{ chatId: CHAT, chatType: 1 }] } as unknown as ChatManagementState
                }
            />
        );

        expect((await screen.findByTestId("thread-task")).textContent).toBe("true 11");
    });
});
