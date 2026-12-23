/**
 * MIP-3274: a task comment is measured with its reactions already present.
 * Neither an empty bubble nor the derived chip groups need a second commit
 * just to finish mounting. Keep the real reaction display under the bubble.
 */
import { Profiler, type ComponentProps, type ReactNode } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReactionTaskCommentEmojiDisplay } from "../components/ui/emoji/ReactionTaskCommentEmojiDisplay";
import { TaskCommentBubble } from "../features/tasks/components/contents/base/sub/TaskCommentBubble";
import type { UserProps } from "../types/admin";
import type { ReactionProps } from "../types/common";
import type { TaskCommentProps } from "../types/tasks";

type BubbleProps = ComponentProps<typeof TaskCommentBubble>;
type DisplayProps = ComponentProps<typeof ReactionTaskCommentEmojiDisplay>;
type ChipProps = {
    emoji: string;
    count: number;
    mine: boolean;
    onClick: () => void;
};
const seen = vi.hoisted(() => ({
    body: vi.fn(),
    reactions: vi.fn<(reactions: ReactionProps[]) => void>(),
    chip: vi.fn<(props: ChipProps) => void>(),
    commit: vi.fn(),
    emit: vi.fn(),
}));

vi.mock("../components/messageBody/MessageBody", () => ({
    MessageBody: () => {
        seen.body();
        return null;
    },
}));
vi.mock("../components/ui/emoji/ReactionTaskCommentEmojiDisplay", async (importOriginal) => {
    const original =
        await importOriginal<
            typeof import("../components/ui/emoji/ReactionTaskCommentEmojiDisplay")
        >();
    return {
        ReactionTaskCommentEmojiDisplay: (props: DisplayProps) => {
            seen.reactions(props.reactions);
            return <original.ReactionTaskCommentEmojiDisplay {...props} />;
        },
    };
});
vi.mock("../components/ui/emoji/ReactionChip", () => ({
    ReactionChip: (props: ChipProps) => {
        seen.chip(props);
        return (
            <button
                aria-label={`${props.emoji} ${props.count}`}
                aria-pressed={props.mine}
                onClick={props.onClick}
            >
                {props.emoji} {props.count}
            </button>
        );
    },
    MoreReactionsChip: ({ text }: { text: string }) => <span>{text}</span>,
}));
vi.mock("../components/ui/AppTooltip", () => ({
    AppTooltip: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../components/ui/emoji/TaskCommentEmojiReaction", () => ({
    TaskCommentEmojiReaction: () => null,
}));
vi.mock("../components/ui/emoji/EmojiPicker", () => ({ EmojiPicker: () => null }));
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ style: "compact", setStyle: vi.fn() }),
}));

const myself = { userId: "u1", userName: "Me", teamId: "t1" } as UserProps;
const ann = { ...myself, userId: "u2", userName: "Ann" };
const comment = (reactions?: ReactionProps[]): TaskCommentProps => ({
    projectId: 7,
    taskId: 42,
    senderId: "u2",
    senderName: "Ann",
    commentId: 3,
    commentBody: [{ type: "paragraph", content: [{ type: "text", text: "hello" }] }],
    tsSent: "2026-12-15T00:00:00Z",
    tsUpdated: "2026-12-15T00:00:00Z",
    isEdited: false,
    ...(reactions === undefined ? {} : { reactions }),
});
const reaction = (id: number, emoji: string, sender = ann): ReactionProps => ({
    id,
    emoji,
    sender,
    tsSent: "2026-12-15T00:00:00Z",
});
const socket = { emit: seen.emit } as unknown as Socket;
const baseProps: Omit<BubbleProps, "comment"> = {
    myself,
    socket,
    currentProjectId: 7,
    setMyself: vi.fn(),
    setIsInEdit: vi.fn(),
    setEditTargetComment: vi.fn(),
    useCM: {} as BubbleProps["useCM"],
    useTEM: {} as BubbleProps["useTEM"],
    useUISM: {} as BubbleProps["useUISM"],
};
const bubble = (value: TaskCommentProps) => (
    <CssVarsProvider>
        <TaskCommentBubble {...baseProps} comment={value} />
    </CssVarsProvider>
);
const display = (reactions: ReactionProps[]) => (
    <Profiler id="task-comment-reactions" onRender={seen.commit}>
        <ReactionTaskCommentEmojiDisplay
            comment={comment()}
            myself={myself}
            reactions={reactions}
            setReactions={vi.fn()}
            socket={socket}
        />
    </Profiler>
);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("a task comment's initial measurement", () => {
    it("already includes server reactions in the first bubble render", () => {
        const reactions = [reaction(1, "👍")];
        render(bubble(comment(reactions)));
        expect(seen.reactions.mock.calls[0]?.[0]).toBe(reactions);
        expect(screen.getByRole("button", { name: "👍 1" })).toBeVisible();
        expect(seen.body).toHaveBeenCalledTimes(1);
    });

    it.each([
        { label: "absent", reactions: undefined },
        { label: "explicitly empty", reactions: [] as ReactionProps[] },
    ])("does not render a second time for $label reactions", ({ reactions }) => {
        render(bubble(comment(reactions)));
        expect(seen.body).toHaveBeenCalledTimes(1);
        expect(seen.reactions).toHaveBeenCalledTimes(1);
        expect(seen.reactions.mock.calls[0]?.[0]).toEqual([]);
    });

    it("adopts remote reactions, preserves an omitted field, and clears only with an explicit array", () => {
        const view = render(bubble(comment([reaction(1, "👍")])));
        const next = [reaction(2, "🚀", myself), reaction(3, "🚀")];
        view.rerender(bubble(comment(next)));
        expect(seen.reactions.mock.lastCall?.[0]).toBe(next);
        expect(screen.queryByRole("button", { name: "👍 1" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "🚀 2" })).toHaveAttribute(
            "aria-pressed",
            "true"
        );

        view.rerender(bubble(comment()));
        expect(seen.reactions.mock.lastCall?.[0]).toBe(next);
        expect(screen.getByRole("button", { name: "🚀 2" })).toHaveAttribute(
            "aria-pressed",
            "true"
        );

        view.rerender(bubble(comment([])));
        expect(seen.reactions.mock.lastCall?.[0]).toEqual([]);
        expect(screen.queryByRole("button", { name: "🚀 2" })).not.toBeInTheDocument();

        // A later remote update still works after an authoritative clear.
        view.rerender(bubble(comment([reaction(4, "🎉")])));
        expect(screen.getByRole("button", { name: "🎉 1" })).toBeVisible();
        view.rerender(bubble(comment([])));
        expect(screen.queryByRole("button", { name: "🎉 1" })).not.toBeInTheDocument();
        expect(seen.emit).not.toHaveBeenCalled();
    });

    it("preserves an optimistic pick through a partial comment so the same pick removes it", () => {
        const view = render(bubble(comment([reaction(1, "👍")])));
        fireEvent.click(screen.getByRole("button", { name: "👍 1" }));
        expect(seen.emit).toHaveBeenCalledTimes(1);
        expect(seen.emit.mock.calls[0]).toMatchObject([
            "task_comment_reaction",
            { method_type: "POST", reaction_emoji: "👍" },
        ]);

        view.rerender(bubble(comment()));
        expect(screen.getByRole("button", { name: "👍 2" })).toHaveAttribute(
            "aria-pressed",
            "true"
        );
        expect(seen.emit).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "👍 2" }));
        expect(screen.getByRole("button", { name: "👍 1" })).toHaveAttribute(
            "aria-pressed",
            "false"
        );
        expect(seen.emit).toHaveBeenCalledTimes(2);
        expect(seen.emit.mock.calls[1]).toMatchObject([
            "task_comment_reaction",
            { method_type: "DELETE", reaction_emoji: "👍" },
        ]);
    });
});

describe("the derived reaction chips", () => {
    it("groups and counts the first render without a post-commit grouping update", () => {
        render(display([reaction(1, "🚀"), reaction(2, "👍", myself), reaction(3, "👍")]));
        expect(
            seen.chip.mock.calls.map(([{ emoji, count, mine }]) => ({ emoji, count, mine }))
        ).toEqual([
            { emoji: "👍", count: 2, mine: true },
            { emoji: "🚀", count: 1, mine: false },
        ]);
        expect(seen.commit).toHaveBeenCalledTimes(1);
    });

    it("commits an empty display once too", () => {
        render(display([]));
        expect(seen.chip).not.toHaveBeenCalled();
        expect(seen.commit).toHaveBeenCalledTimes(1);
    });

    it("uses changed groups in that render, with no stale chips or extra commit", () => {
        const view = render(display([reaction(1, "👍")]));
        seen.chip.mockClear();
        seen.commit.mockClear();
        view.rerender(display([reaction(2, "🚀", myself), reaction(3, "🚀")]));
        expect(
            seen.chip.mock.calls.map(([{ emoji, count, mine }]) => ({ emoji, count, mine }))
        ).toEqual([{ emoji: "🚀", count: 2, mine: true }]);
        expect(seen.commit).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("button", { name: "👍 1" })).not.toBeInTheDocument();

        seen.chip.mockClear();
        seen.commit.mockClear();
        view.rerender(display([]));
        expect(seen.chip).not.toHaveBeenCalled();
        expect(seen.commit).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });
});
