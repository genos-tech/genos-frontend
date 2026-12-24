/**
 * MIP-3677: a DM or group thread opened from Activity or the flagged list selects the task the
 * thread names, which there is on the task's card reply and not on the first message.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ChatListItemForActivity } from "../features/chat/components/sidebar/activity/chatListItemForActivity";
import { ChatListItemForFlagMessages } from "../features/chat/components/sidebar/chatListItemForFlagMessages";

const CHAT = "11111111-1111-4111-8111-111111111111";
const ROOT = "22222222-2222-4222-8222-222222222222";
const REPLY = "44444444-4444-4444-8444-444444444444";

const thread = vi.hoisted(() => ({ messages: [] as unknown[] }));

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../services/channel/channelService", () => ({
    channelService: {
        getSnapshot: () => ({ flagByMessageId: new Map() }),
        subscribe: () => () => {},
        syncChannel: vi.fn(async () => {}),
    },
}));
vi.mock("../features/chat/services/loadV3SpecificThreadMessages", () => ({
    loadV3SpecificThreadMessages: vi.fn(async () => thread.messages),
    readV3CachedThreadMessages: () => thread.messages,
}));
vi.mock("../features/chat/services/loadV3SpecificMessages", () => ({
    loadV3SpecificMessages: vi.fn(async () => []),
    readV3CachedMessages: () => [],
}));
vi.mock("../features/chat/hooks/useMessageReminder", () => ({ useMessageReminder: () => null }));
vi.mock("../features/chat/hooks/useActivityStatus", () => ({
    useActivityStatus: () => ({ updateActivityReadStatus: vi.fn(), groupedReactions: [] }),
}));
vi.mock("../features/chat/components/sidebar/activity/ActivityContent", () => ({
    ActivityContent: () => null,
}));
vi.mock("../features/chat/components/sidebar/activity/ActivityHeader", () => ({
    ActivityHeader: ({ ids }: { ids: { title: string } }) => <span id={ids.title}>the card</span>,
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));

afterEach(cleanup);

const message = (id: string, task: number | null) => ({
    messageIdWithChatIdAndThreadId: id,
    messageId: 1,
    taskExist: task !== null,
    taskId: task,
});
const root = message(ROOT, null);
const plainReply = message(REPLY, null);
const card = message("33333333-3333-4333-8333-333333333333", 11);

const myself = { userId: "me", userName: "Me", userEmail: "", teamId: "t1" } as never;
const managers = () => {
    const useCM = {
        allChats: [{ chatId: CHAT, chatType: 1, chatName: "Bob" }],
        setNotMoveChatPaneType: vi.fn(),
        setCurrentMainChat: vi.fn(),
        setCurrentSubChat: vi.fn(),
        setCurrentThreadChat: vi.fn(),
        setIsMainChatVisible: vi.fn(),
        setIsThreadVisible: vi.fn(),
    };
    const useTM = { isCreatingTask: { flag: false }, setCurrentPreviewTaskId: vi.fn() };
    return { useCM, useTM };
};

const openFromActivity = async () => {
    const { useCM, useTM } = managers();
    const activity = {
        activityId: "a-1",
        chatId: CHAT,
        chatName: "Bob",
        chatType: 1,
        isRead: true,
        isThread: true,
        messageId: 4,
        taskId: 0,
        threadId: ROOT,
        threadMessageUniqueKey: REPLY,
    };
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <ChatListItemForActivity
                    activity={activity as never}
                    activityMessages={[activity as never]}
                    myself={myself}
                    selectedActivityId=""
                    setCurrentProject={vi.fn()}
                    setMyself={vi.fn()}
                    setSelectedActivityId={vi.fn()}
                    socket={null}
                    useCM={useCM as never}
                    useTEM={{ teamMemberProfiles: {} } as never}
                    useTM={useTM as never}
                    useUISM={{} as never}
                />
            </MemoryRouter>
        </CssVarsProvider>
    );
    await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /the card/ }));
    });
    return { useCM, useTM };
};

const openFromFlagged = async () => {
    const { useCM, useTM } = managers();
    const flag = {
        flaggedMessageId: "f-1",
        chatId: CHAT,
        chatName: "Bob",
        chatType: 1,
        dmPartnerUser: { userId: "b", userName: "Bob", userEmail: "" },
        contentText: "a flagged reply",
        messageId: REPLY,
        threadId: ROOT,
        taskId: 0,
        isThread: true,
        tsSent: "2026-12-24T00:00:00Z",
    };
    render(
        <CssVarsProvider>
            <MemoryRouter>
                <ChatListItemForFlagMessages
                    flaggedMessage={flag as never}
                    myself={myself}
                    selectedFlaggedMessageId=""
                    setCurrentProject={vi.fn()}
                    setMyself={vi.fn()}
                    setSelectedFlaggedMessageId={vi.fn()}
                    socket={null}
                    useCM={useCM as never}
                    useTEM={{ teamMemberProfiles: {} } as never}
                    useTM={useTM as never}
                    useUISM={{} as never}
                />
            </MemoryRouter>
        </CssVarsProvider>
    );
    await act(async () => {
        fireEvent.click(screen.getByText("a flagged reply"));
    });
    return { useCM, useTM };
};

describe.each([
    ["Activity", openFromActivity],
    ["the flagged list", openFromFlagged],
])("a DM thread opened from %s", (_from, open) => {
    it("selects the task of its card reply", async () => {
        thread.messages = [root, plainReply, card];
        const { useCM, useTM } = await open();
        expect(useCM.setCurrentThreadChat).toHaveBeenCalledWith(
            expect.objectContaining({ taskExist: true, taskId: 11 })
        );
        expect(useTM.setCurrentPreviewTaskId).toHaveBeenCalledWith(11);
    });

    it("names no project for it, as a DM has none", async () => {
        thread.messages = [root, plainReply, card];
        const { useCM } = await open();
        expect(useCM.setCurrentThreadChat.mock.calls[0][0].project?.projectId).toBeUndefined();
    });

    it("selects none when no message names a task", async () => {
        thread.messages = [root, plainReply];
        const { useCM, useTM } = await open();
        expect(useCM.setCurrentThreadChat).toHaveBeenCalledWith(
            expect.objectContaining({ taskExist: false })
        );
        expect(useTM.setCurrentPreviewTaskId).not.toHaveBeenCalled();
    });
});
