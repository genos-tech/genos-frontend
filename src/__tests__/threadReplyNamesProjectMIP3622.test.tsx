/**
 * MIP-3622: the reply button of a DM or group message opens its thread and selects the thread's
 * task together with the project that task is in.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MessageBubble } from "../features/chat/components/bubbles/MessageBubble";

vi.mock("../components/messageBody/MessageBody", () => ({ MessageBody: () => <div>hi</div> }));
vi.mock("../components/ui/emoji/EmojiReaction", () => ({ EmojiReaction: () => null }));
vi.mock("../features/chat/components/bubbles/BubbleMoreMenu", () => ({
    BubbleMoreMenu: () => null,
}));
vi.mock("../features/chat/components/bubbles/BubbleUnderBar", () => ({
    BubbleUnderBar: ({ replayHandler }: { replayHandler: () => void }) => (
        <button onClick={() => replayHandler()}>reply</button>
    ),
}));
vi.mock("../features/chat/components/bubbles/BubbleUserName", () => ({
    BubbleUserName: () => null,
}));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ setStyle: () => {}, style: "bubble" }),
}));
const thread = vi.hoisted(() => ({ messages: [] as unknown[] }));
vi.mock("../features/chat/services/loadV3SpecificThreadMessages", () => ({
    loadV3SpecificThreadMessages: vi.fn(async () => thread.messages),
}));

const message = (taskId: number | null, project?: { projectId: number }) =>
    ({
        messageId: 7,
        messageIdWithChatId: "ch#7",
        content: [{ type: "paragraph", content: [{ type: "text", text: "hi", styles: {} }] }],
        numReplies: 1,
        taskId,
        project,
        reactions: [],
        sender: { userId: "u2", userName: "Ann", isSystemUser: false },
        tsSent: "2026-07-20T09:12:00Z",
        tsUpdated: "2026-07-20T09:12:00Z",
    }) as never;

const reply = (root: never) => {
    const setCurrentPreviewTaskId = vi.fn();
    render(
        <CssVarsProvider>
            <MessageBubble
                chat={{ chatId: "ch", chatType: 1, chatName: "Ann", messages: [] } as never}
                isFocused={false}
                isSimpleBubble={false}
                message={root}
                myself={{ userId: "u1", teamId: "t1" } as never}
                setEditTargetMessage={vi.fn()}
                setIsInEdit={vi.fn()}
                setMyself={vi.fn()}
                setTodoFromMessageBubble={vi.fn()}
                socket={null}
                usePM={{ setCurrentProject: vi.fn() } as never}
                useTEM={{} as never}
                useTM={{ setCurrentPreviewTaskId, setIsCreatingTask: vi.fn() } as never}
                useUISM={{} as never}
                variant="received"
                useCM={
                    {
                        flaggedMessages: [],
                        setFlaggedMessages: vi.fn(),
                        setIsMainChatVisible: vi.fn(),
                        setIsThreadVisible: vi.fn(),
                        setCurrentThreadChat: vi.fn(),
                    } as never
                }
            />
        </CssVarsProvider>
    );
    fireEvent.click(screen.getByText("reply"));
    return setCurrentPreviewTaskId;
};

describe("a thread opened from its reply button names its task's project (MIP-3622)", () => {
    beforeEach(() => {
        thread.messages = [];
    });

    it("a task made in the thread: the project of its card reply", async () => {
        thread.messages = [{ taskExist: true, taskId: 50, project: { projectId: 2 } }];

        const select = reply(message(null));

        await waitFor(() => expect(select).toHaveBeenCalledWith(50, 2));
    });

    it("a message that carries its task: the message's project", () => {
        const select = reply(message(50, { projectId: 2 }));

        expect(select).toHaveBeenCalledWith(50, 2);
    });
});
