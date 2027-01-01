/**
 * MIP-3922: the address of a conversation opens it, with and without messages.
 */

import { renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useChatRouting } from "../features/chat/hooks/useChatRouting";
import { readV3CachedMessages } from "../features/chat/services/loadV3SpecificMessages";

vi.mock("../features/chat/services/loadV3SpecificMessages", () => ({
    loadV3SpecificMessages: vi.fn(async () => []),
    readV3CachedMessages: vi.fn(() => []),
}));

const CHAT = "11111111-1111-4111-8111-111111111111";

const open = (path: string, currentMainChat?: { chatId: string; chatType: number }) => {
    const useCM = {
        allChats: [
            { chatId: CHAT, chatType: 1, chatName: "Sam", dmPartnerUser: { userId: "u2" } },
        ],
        currentChatPaneType: 1,
        currentMainChat,
        currentThreadChat: undefined,
        isThreadVisible: false,
        notMoveChatPaneType: false,
        setCurrentChatPaneType: vi.fn(),
        setCurrentMainChat: vi.fn(),
        setCurrentThreadChat: vi.fn(),
        setIsMainChatVisible: vi.fn(),
        setIsThreadVisible: vi.fn(),
        setNotMoveChatPaneType: vi.fn(),
    };
    renderHook(
        () =>
            useChatRouting({
                useCM: useCM as never,
                useTM: {} as never,
                myself: { userId: "u1", teamId: "t1" } as never,
                isActiveRoute: true,
            }),
        {
            wrapper: ({ children }) => (
                <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
            ),
        }
    );
    return useCM;
};

describe("a conversation's address", () => {
    beforeEach(() => vi.mocked(readV3CachedMessages).mockReturnValue([]));

    it.each([
        ["nothing is open", undefined],
        ["the placeholder chat is open", { chatId: "", chatType: -1 }],
    ])("opens a direct message with no messages when %s", async (_, current) => {
        const useCM = open(`/workspace/chat/dm/${CHAT}`, current);
        await waitFor(() => expect(useCM.setIsMainChatVisible).toHaveBeenCalledWith(true));
        expect(useCM.setCurrentMainChat).toHaveBeenLastCalledWith(
            expect.objectContaining({
                chatId: CHAT,
                chatName: "Sam",
                lastReadMessageId: "",
                messages: [],
            })
        );
    });

    it("opens a direct message with messages at the last one", async () => {
        vi.mocked(readV3CachedMessages).mockReturnValue([{ messageId: 7 }] as never);
        const useCM = open(`/workspace/chat/dm/${CHAT}`);
        await waitFor(() => expect(useCM.setCurrentMainChat).toHaveBeenCalled());
        expect(useCM.setCurrentMainChat).toHaveBeenCalledWith(
            expect.objectContaining({ chatId: CHAT, lastReadMessageId: "7" })
        );
    });
});
