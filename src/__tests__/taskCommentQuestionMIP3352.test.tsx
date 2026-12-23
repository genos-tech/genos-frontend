/**
 * MIP-3352: the comment bubble draws an agent's question under its text only when the list hands
 * it one. An ordinary comment, a switch that is off and an older server leave it exactly as it was,
 * and a changed question reaches a bubble the memo would otherwise have skipped.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TaskCommentBubble } from "../features/tasks/components/contents/base/sub/TaskCommentBubble";
import { mapTaskQuestion } from "../features/tasks/services/taskQuestions";
import { ChatManagementState } from "../hooks/chats/useChatManagement";
import { TeamManagementState } from "../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../hooks/common/useUIStateManagement";
import { UserProps } from "../types/admin";
import { TaskCommentProps } from "../types/tasks";

vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ setStyle: () => {}, style: "compact" }),
}));
vi.mock("../components/messageBody/MessageBody", () => ({
    MessageBody: () => <div data-testid="message-body" />,
}));
vi.mock("../components/ui/emoji/ReactionTaskCommentEmojiDisplay", () => ({
    ReactionTaskCommentEmojiDisplay: () => <div data-testid="reactions" />,
}));
vi.mock("../components/ui/emoji/TaskCommentEmojiReaction", () => ({
    TaskCommentEmojiReaction: () => <div data-testid="quick-emoji-reaction" />,
}));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({
    UserAvatar: () => <div data-testid="avatar" />,
}));

const myself = { userId: "u1", teamId: "t1" } as UserProps;
const comment: TaskCommentProps = {
    projectId: 7,
    taskId: 42,
    senderId: "agent",
    senderName: "An agent",
    commentId: 1,
    commentBody: [{ type: "paragraph", content: [{ type: "text", text: "Ship on Friday?" }] }],
    tsSent: "2026-12-19T09:00:00Z",
    tsUpdated: "2026-12-19T09:00:00Z",
    isEdited: false,
};
const wire = (o: Record<string, unknown> = {}) => ({
    comment_id: 1,
    question: "Ship on Friday?",
    options: ["Yes", "No"],
    recommendation: "Yes",
    due_date: null,
    decider: { id: "u1", name: "Ken" },
    state: "open",
    can_answer: true,
    answer: null,
    ...o,
});

const tree = (extra: Record<string, unknown> = {}) => (
    <CssVarsProvider>
        <TaskCommentBubble
            comment={comment}
            myself={myself}
            setEditTargetComment={vi.fn()}
            setIsInEdit={vi.fn()}
            setMyself={vi.fn()}
            socket={null}
            useCM={{} as unknown as ChatManagementState}
            useTEM={{} as unknown as TeamManagementState}
            useUISM={{} as unknown as UIStateManagementState}
            {...extra}
        />
    </CssVarsProvider>
);

describe("a question under its comment", () => {
    beforeEach(() => vi.clearAllMocks());

    it("draws the answer buttons for the decider, and a tap goes to the list's handler", () => {
        const onAnswerQuestion = vi.fn();
        const question = mapTaskQuestion(wire())!;
        render(tree({ question, onAnswerQuestion }));
        expect(screen.getByTestId("message-body")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "No" }));
        expect(onAnswerQuestion).toHaveBeenCalledWith(question, "No");
    });

    it("draws nothing extra for an ordinary comment, or when the list has no question", () => {
        const { container } = render(tree());
        expect(screen.queryByRole("button", { name: "No" })).toBeNull();
        expect(container.querySelector('[data-testid="task-question-waiting"]')).toBeNull();
        expect(container.querySelector('[data-testid="task-question-state"]')).toBeNull();
    });

    it("shows a changed question on a bubble whose comment did not change", () => {
        const onAnswerQuestion = vi.fn();
        const open = mapTaskQuestion(wire())!;
        const { rerender } = render(tree({ question: open, onAnswerQuestion }));
        expect(screen.getByRole("button", { name: "No" })).toBeInTheDocument();
        const done = mapTaskQuestion(
            wire({
                state: "answered",
                can_answer: false,
                answer: { choice: "No", by: "Ken", where: "Genos", at: "2026-12-19T10:00:00Z" },
            })
        )!;
        rerender(tree({ question: done, onAnswerQuestion }));
        expect(screen.queryByRole("button", { name: "No" })).toBeNull();
        expect(screen.getByTestId("agent-question-status-line").textContent).toContain(
            "Answered: No · by Ken · Genos"
        );
    });

    it("shows the outcome of a tap on a bubble whose question did not change", () => {
        const onAnswerQuestion = vi.fn();
        const question = mapTaskQuestion(wire())!;
        const { rerender } = render(tree({ question, onAnswerQuestion }));
        rerender(
            tree({ question, onAnswerQuestion, questionOutcome: { kind: "saved", answer: "Yes" } })
        );
        expect(screen.getByTestId("agent-question-answer").textContent).toBe("Answered: Yes");
    });
});
