/** The chat row's "..." menu offers "Mark as unread" on a chat that is read. */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatListItemActions } from "../features/chat/components/sidebar/ChatListItemActions";
import { enFull as en } from "../i18n/locales/en/full";
import type { UserProps } from "../types/admin";
import type { AllChatProps } from "../types/chat";

const markUnread = vi.fn();
vi.mock("../services/channel/channelService", () => ({
    channelService: { markUnread: (id: string) => markUnread(id) },
}));
vi.mock("../context/authState", () => ({
    useOptionalAccessToken: () => "token",
}));
const toastError = vi.fn();
vi.mock("../components/ui/feedback/toastStore", () => ({
    toast: { success: vi.fn(), error: (m: string) => toastError(m) },
}));

afterEach(() => {
    cleanup();
    markUnread.mockReset();
    toastError.mockReset();
});

const mount = (lastReadMessageId: string, latestSeq: number) => {
    const chat = {
        chatId: "c1",
        chatType: 2,
        isPinned: false,
        dmPartnerUser: { userId: "" },
        lastReadMessageId,
        latestMessage: { messageId: latestSeq },
    } as unknown as AllChatProps;
    render(
        <CssVarsProvider>
            <ChatListItemActions
                chat={chat}
                incompleteTodoCount={0}
                isPinned={false}
                isToDoVisible={false}
                myself={{ userId: "u1", customStatus: "" } as UserProps}
                setIsToDoVisible={vi.fn()}
                onPinClick={vi.fn()}
                onSplitClick={vi.fn()}
            />
        </CssVarsProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: en.common.ui.moreMenu.ariaLabel }));
};

describe("chat row menu: mark as unread", () => {
    it("marks a chat that is read", async () => {
        markUnread.mockResolvedValue(undefined);
        mount("4", 4);
        fireEvent.click(await screen.findByText(en.chat.listItem.markUnread));
        await waitFor(() => expect(markUnread).toHaveBeenCalledWith("c1"));
        expect(toastError).not.toHaveBeenCalled();
    });

    it("says so when it could not", async () => {
        markUnread.mockRejectedValue(new Error("offline"));
        mount("4", 4);
        fireEvent.click(await screen.findByText(en.chat.listItem.markUnread));
        await waitFor(() =>
            expect(toastError).toHaveBeenCalledWith(en.chat.listItem.markUnreadFailed)
        );
    });

    it.each([
        ["already unread", "0", 4],
        ["without a message", "0", 0],
    ])("is not offered for a chat %s", (_name, lastRead, latest) => {
        mount(lastRead, latest);
        expect(screen.queryByText(en.chat.listItem.markUnread)).toBeNull();
    });
});
