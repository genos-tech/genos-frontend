/**
 * MIP-4181: a task shows its latest 3 comments; the older ones are one press away, and a link to
 * one of them shows them all.
 */
import type { CSSProperties, ReactNode } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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
const comment = (commentId: number, tsSent = "2026-12-19T00:00:00Z"): TaskCommentProps => ({
    projectId: 7,
    taskId: 42,
    senderId: "u2",
    senderName: "Ann",
    commentId,
    commentBody: [{ type: "paragraph", content: [{ type: "text", text: `c${commentId}` }] }],
    tsSent,
    tsUpdated: "2026-12-19T00:00:00Z",
    isEdited: false,
});

const list = (comments: TaskCommentProps[], focusedCommentId?: number) => (
    <CssVarsProvider>
        <TaskCommentList
            focusedCommentId={focusedCommentId}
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

const shown = () =>
    screen.queryAllByTestId(/^bubble-/).map((e) => Number(e.dataset.testid?.slice(7)));

const five = [1, 2, 3, 4, 5].map((id) => comment(id));

describe("latest comments of a task", () => {
    get.mockResolvedValue({ data: [] });

    it("shows all of 3 or fewer, with no button", () => {
        render(list(five.slice(0, 3)));
        expect(shown()).toEqual([1, 2, 3]);
        expect(screen.queryByTestId("task-comments-older")).toBeNull();
    });

    it("shows the latest 3 and the rest on a press", () => {
        render(list(five));
        expect(shown()).toEqual([3, 4, 5]);
        const button = screen.getByTestId("task-comments-older");
        expect(button.textContent).toBe("Older comments (2)");
        fireEvent.click(button);
        expect(shown()).toEqual([1, 2, 3, 4, 5]);
        expect(screen.queryByTestId("task-comments-older")).toBeNull();
    });

    it("keeps what is on screen when a new comment arrives", () => {
        const view = render(list(five));
        view.rerender(list([...five, comment(6, new Date(Date.now() + 1000).toISOString())]));
        expect(shown()).toEqual([3, 4, 5, 6]);
    });

    it("shows them all for a link to an older one, and stays so", () => {
        const view = render(list(five, 1));
        expect(shown()).toEqual([1, 2, 3, 4, 5]);
        view.rerender(list(five, 5));
        expect(shown()).toEqual([1, 2, 3, 4, 5]);
    });

    it("starts folded again on another task", () => {
        const view = render(list(five));
        fireEvent.click(screen.getByTestId("task-comments-older"));
        view.rerender(list(five.map((c) => ({ ...c, taskId: 43 }))));
        expect(shown()).toEqual([3, 4, 5]);
    });
});
