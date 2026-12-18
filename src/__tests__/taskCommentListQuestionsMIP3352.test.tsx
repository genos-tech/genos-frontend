/**
 * MIP-3352: the comment list reads the agent questions of its task once and hands each bubble its
 * own (keyed by comment id). A task with none, a server without the endpoint and a switch that is
 * off hand nothing, so every comment stays as it was.
 */
import type { CSSProperties, ReactNode } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TaskCommentList } from "../features/tasks/components/contents/base/sub/TaskCommentList";
import type { UserProps } from "../types/admin";
import type { TaskCommentProps } from "../types/tasks";

const get = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ get, post: vi.fn() }) }));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "tok" }),
    useOptionalAccessToken: () => "tok",
}));
vi.mock("react-virtuoso", () => ({
    Virtuoso: (props: {
        totalCount: number;
        itemContent: (index: number) => ReactNode;
        style?: CSSProperties;
    }) => (
        <div data-testid="comment-viewport">
            {Array.from({ length: props.totalCount }, (_, i) => (
                <div key={i}>{props.itemContent(i)}</div>
            ))}
        </div>
    ),
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskCommentBubble", () => ({
    TaskCommentBubble: (props: {
        comment: TaskCommentProps;
        question?: { state: string; options: string[] };
        questionOutcome?: unknown;
        onAnswerQuestion?: unknown;
    }) => (
        <div
            data-answerable={String(typeof props.onAnswerQuestion === "function")}
            data-options={props.question?.options.join("|") ?? ""}
            data-question={props.question?.state ?? ""}
            data-testid={`bubble-${props.comment.commentId}`}
        />
    ),
}));
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ style: "compact", setStyle: vi.fn() }),
}));
vi.mock("../features/tasks/hooks/taskCommentHooks", () => ({
    useRevealFocusedComment: () => {},
    useScrollToTaskCommentByCommentId: () => {},
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));

const myself = { userId: "u1", teamId: "t1" } as UserProps;
const comment = (commentId: number): TaskCommentProps => ({
    projectId: 7,
    taskId: 42,
    senderId: "u2",
    senderName: "Ann",
    commentId,
    commentBody: [{ type: "paragraph", content: [{ type: "text", text: `c${commentId}` }] }],
    tsSent: "2026-12-19T00:00:00Z",
    tsUpdated: "2026-12-19T00:00:00Z",
    isEdited: false,
});

const list = (comments: TaskCommentProps[]) => (
    <CssVarsProvider>
        <TaskCommentList
            myself={myself}
            setEditTargetComment={vi.fn()}
            setIsInEdit={vi.fn()}
            setMyself={vi.fn()}
            socket={null}
            taskComments={comments}
            useCM={{} as never}
            useTEM={{} as never}
            useTM={{} as never}
            useUISM={{} as never}
        />
    </CssVarsProvider>
);

describe("the comment list and the agent questions", () => {
    beforeEach(() => {
        get.mockReset();
    });

    it("hands the question to its own comment and to no other", async () => {
        get.mockResolvedValue({
            data: {
                questions: [
                    {
                        comment_id: 3,
                        question: "Ship on Friday?",
                        options: ["Yes", "No"],
                        state: "open",
                        can_answer: true,
                        decider: { id: "u1", name: "Ken" },
                    },
                ],
            },
        });
        render(list([comment(2), comment(3), comment(4)]));
        await waitFor(() =>
            expect(screen.getByTestId("bubble-3").getAttribute("data-question")).toBe("open")
        );
        expect(screen.getByTestId("bubble-3").getAttribute("data-options")).toBe("Yes|No");
        expect(screen.getByTestId("bubble-2").getAttribute("data-question")).toBe("");
        expect(screen.getByTestId("bubble-4").getAttribute("data-question")).toBe("");
        expect(get).toHaveBeenCalledTimes(1);
        expect(get).toHaveBeenCalledWith("/task/questions/by-task/", {
            params: { team_id: "t1", task_id: 42 },
            suppressErrorToast: true,
        });
    });

    it("hands nothing over on a server that has no such endpoint", async () => {
        get.mockRejectedValue({ isAxiosError: true, response: { status: 404 } });
        render(list([comment(2), comment(3)]));
        await waitFor(() => expect(get).toHaveBeenCalled());
        for (const id of [2, 3]) {
            expect(screen.getByTestId(`bubble-${id}`).getAttribute("data-question")).toBe("");
        }
    });

    it("asks nothing for a task with no comments", () => {
        render(list([]));
        expect(get).not.toHaveBeenCalled();
    });
});
