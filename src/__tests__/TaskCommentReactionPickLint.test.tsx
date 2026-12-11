// Lint (exhaustive-deps) in TaskCommentBubble: the reaction toggle runs on a
// pick only, and reads the comment and props as they are at that moment.

import { act } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render } from "@testing-library/react";
import type { Socket } from "socket.io-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TaskCommentBubble } from "../features/tasks/components/contents/base/sub/TaskCommentBubble";
import { ChatManagementState } from "../hooks/chats/useChatManagement";
import { TeamManagementState } from "../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../hooks/common/useUIStateManagement";
import { UserProps } from "../types/admin";
import { TaskCommentProps } from "../types/tasks";

const picker = vi.hoisted(() => ({
    open: () => {},
    pick: (() => {}) as (emoji: string) => void,
}));

vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ setStyle: () => {}, style: "compact" }),
}));
vi.mock("../components/messageBody/MessageBody", () => ({ MessageBody: () => null }));
vi.mock("../components/ui/emoji/ReactionTaskCommentEmojiDisplay", () => ({
    ReactionTaskCommentEmojiDisplay: () => null,
}));
// The quick row opens the picker; the picker is what hands over the emoji.
vi.mock("../components/ui/emoji/TaskCommentEmojiReaction", () => ({
    TaskCommentEmojiReaction: (p: { setShowEmojiPicker: (open: boolean) => void }) => {
        picker.open = () => p.setShowEmojiPicker(true);
        return null;
    },
}));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({
    EmojiPicker: (p: { setSelectedEmoji: (emoji: string) => void }) => {
        picker.pick = p.setSelectedEmoji;
        return null;
    },
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));

const myself = { userId: "u1", teamId: "t1" } as UserProps;
const comment = (o: Partial<TaskCommentProps> = {}): TaskCommentProps => ({
    projectId: 7,
    taskId: 42,
    senderId: "u1",
    senderName: "Me",
    commentId: 3,
    commentBody: [{ type: "paragraph", content: [{ type: "text", text: "hello" }] }],
    tsSent: "2026-07-17T00:00:00Z",
    tsUpdated: "2026-07-17T00:00:00Z",
    isEdited: false,
    ...o,
});

const emit = vi.fn();
const socket = { emit } as unknown as Socket;

const tree = (c: TaskCommentProps, projectName: string) => (
    <CssVarsProvider>
        <TaskCommentBubble
            comment={c}
            currentProjectId={7}
            currentProjectName={projectName}
            myself={myself}
            setEditTargetComment={vi.fn()}
            setIsInEdit={vi.fn()}
            setMyself={vi.fn()}
            socket={socket}
            useCM={{} as unknown as ChatManagementState}
            useTEM={{} as unknown as TeamManagementState}
            useUISM={{} as unknown as UIStateManagementState}
        />
    </CssVarsProvider>
);

describe("task comment reaction pick", () => {
    beforeEach(() => emit.mockClear());

    it("emits once per pick, with the props of that moment, and not on later renders", async () => {
        const { container, rerender } = render(tree(comment(), "Old name"));
        // The quick row is in the hover toolbar.
        fireEvent.mouseEnter(container.querySelector("[data-bubble-layout]") as HTMLElement);
        rerender(tree(comment(), "New name"));

        await act(async () => picker.open());
        await act(async () => picker.pick("👍"));
        expect(emit).toHaveBeenCalledTimes(1);
        expect(emit.mock.calls[0][1]).toMatchObject({
            method_type: "POST",
            project_name: "New name",
            reaction_emoji: "👍",
        });

        rerender(tree(comment(), "Third name"));
        expect(emit).toHaveBeenCalledTimes(1);

        // The same emoji again takes it back.
        await act(async () => picker.pick("👍"));
        expect(emit).toHaveBeenCalledTimes(2);
        expect(emit.mock.calls[1][1]).toMatchObject({ method_type: "DELETE" });
    });
});
