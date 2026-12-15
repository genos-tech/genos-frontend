/**
 * MIP-3274: both task-comment surfaces correct measurements before paint and
 * keep Virtuoso's inputs steady. jsdom cannot measure layout, so the mock
 * exposes the actual viewport style and drives Virtuoso's height reports.
 */
import { useEffect, type ComponentProps, type CSSProperties } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskCommentList } from "../features/tasks/components/contents/base/sub/TaskCommentList";
import type { BubbleStyle } from "../hooks/common/bubbleStylePreferenceState";
import type { UserProps } from "../types/admin";
import type { TaskCommentProps } from "../types/tasks";

type ListProps = ComponentProps<typeof TaskCommentList>;
type CapturedVirtuosoProps = {
    defaultItemHeight?: number;
    skipAnimationFrameInResizeObserver?: boolean;
    components?: unknown;
    increaseViewportBy?: unknown;
    itemContent?: unknown;
    followOutput?: unknown;
    style?: CSSProperties;
    scrollerRef?: (element: HTMLElement | Window | null) => void;
    isScrolling?: (scrolling: boolean) => void;
    totalListHeightChanged?: (height: number) => void;
};

const seen = vi.hoisted(() => ({
    list: vi.fn<(props: CapturedVirtuosoProps) => void>(),
    mount: vi.fn(),
    unmount: vi.fn(),
    navigate: vi.fn(),
    style: "compact" as BubbleStyle,
}));

vi.mock("react-virtuoso", () => ({
    Virtuoso: (props: CapturedVirtuosoProps) => {
        seen.list(props);
        useEffect(() => {
            seen.mount();
            return () => {
                seen.unmount();
            };
        }, []);
        return <div data-testid="comment-viewport" style={props.style} />;
    },
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskCommentBubble", () => ({
    TaskCommentBubble: () => null,
}));
vi.mock("../hooks/common/bubbleStylePreferenceState", () => ({
    useBubbleStylePreference: () => ({ style: seen.style, setStyle: vi.fn() }),
}));
vi.mock("../features/tasks/hooks/taskCommentHooks", () => ({
    useRevealFocusedComment: () => {},
    useScrollToTaskCommentByCommentId: () => {},
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => seen.navigate }));

const myself = { userId: "u1", teamId: "t1" } as UserProps;
const comments: TaskCommentProps[] = [
    {
        projectId: 7,
        taskId: 42,
        senderId: "u2",
        senderName: "Ann",
        commentId: 3,
        commentBody: [{ type: "paragraph", content: [{ type: "text", text: "hello" }] }],
        tsSent: "2026-12-15T00:00:00Z",
        tsUpdated: "2026-12-15T00:00:00Z",
        isEdited: false,
    },
];
const baseProps: ListProps = {
    socket: null,
    myself,
    setMyself: vi.fn(),
    taskComments: comments,
    setIsInEdit: vi.fn(),
    setEditTargetComment: vi.fn(),
    useCM: {} as ListProps["useCM"],
    useTEM: {} as ListProps["useTEM"],
    useTM: {} as ListProps["useTM"],
    useUISM: {} as ListProps["useUISM"],
};
const tree = (overrides: Partial<ListProps> = {}) => (
    <CssVarsProvider>
        <TaskCommentList {...baseProps} {...overrides} />
    </CssVarsProvider>
);
const latest = (): CapturedVirtuosoProps => {
    const props = seen.list.mock.lastCall?.[0];
    if (!props) throw new Error("TaskCommentList did not render Virtuoso");
    return props;
};
const measure = (height: number) => {
    const report = latest().totalListHeightChanged;
    if (!report) throw new Error("The capped comment list has no height callback");
    act(() => report(height));
};
const expectHeight = (height: number) =>
    expect(screen.getByTestId("comment-viewport")).toHaveStyle({ height: `${height}px` });

beforeEach(() => {
    vi.clearAllMocks();
    seen.style = "compact";
});
afterEach(cleanup);

describe.each([
    ["the PM Comments tab", true],
    ["the task panel/modal", false],
] as const)("%s", (_name, fillContainer) => {
    it.each([
        ["compact", 48],
        ["bubble", 80],
    ] as const)(
        "corrects %s rows before paint and starts with a useful estimate",
        (style, height) => {
            seen.style = style;
            render(tree({ fillContainer }));
            expect(latest().skipAnimationFrameInResizeObserver).toBe(true);
            expect(latest().defaultItemHeight).toBe(height);
        }
    );

    it("keeps measurement/scroll inputs stable across an unchanged parent render", () => {
        const view = render(tree({ fillContainer }));
        const first = latest();
        view.rerender(tree({ fillContainer }));
        const next = latest();
        expect(seen.list.mock.calls.length).toBeGreaterThan(1);
        for (const prop of [
            "scrollerRef",
            "increaseViewportBy",
            "style",
            "components",
            "itemContent",
            "isScrolling",
            "followOutput",
            ...(!fillContainer ? (["totalListHeightChanged"] as const) : []),
        ] as const) {
            expect(next[prop], prop).toBe(first[prop]);
        }
    });

    it("toggles hover suppression on the current scroller without rendering again", () => {
        render(tree({ fillContainer }));
        const props = latest();
        expect(props.scrollerRef).toBeTypeOf("function");
        expect(props.isScrolling).toBeTypeOf("function");
        const scroller = document.createElement("div");
        props.scrollerRef?.(scroller);
        seen.list.mockClear();
        act(() => props.isScrolling?.(true));
        expect(scroller).toHaveClass("comment-scrolling");
        act(() => props.isScrolling?.(false));
        expect(scroller).not.toHaveClass("comment-scrolling");
        props.scrollerRef?.(null);
        act(() => props.isScrolling?.(true));
        expect(scroller).not.toHaveClass("comment-scrolling");
        expect(seen.list).not.toHaveBeenCalled();
    });

    it("remeasures the rows on a layout-style change, not on ordinary renders", () => {
        const view = render(tree({ fillContainer }));
        expect(seen.mount).toHaveBeenCalledTimes(1);
        view.rerender(tree({ fillContainer }));
        expect(seen.mount).toHaveBeenCalledTimes(1);

        seen.style = "bubble";
        view.rerender(tree({ fillContainer }));
        expect(latest().defaultItemHeight).toBe(80);
        expect(seen.mount).toHaveBeenCalledTimes(2);
        expect(seen.unmount).toHaveBeenCalledTimes(1);

        seen.style = "compact";
        view.rerender(tree({ fillContainer }));
        expect(latest().defaultItemHeight).toBe(48);
        expect(seen.mount).toHaveBeenCalledTimes(3);
        expect(seen.unmount).toHaveBeenCalledTimes(2);
    });
});

describe("the capped task-panel/modal viewport", () => {
    it("does not render again for content measurements that are already over the cap", () => {
        render(tree({ maxHeight: 400 }));
        expectHeight(400);
        const report = latest().totalListHeightChanged;
        if (!report) throw new Error("Missing height callback");
        seen.list.mockClear();
        for (const height of [900, 1_100, 1_400, 950]) {
            act(() => report(height));
            expect(seen.list).not.toHaveBeenCalled();
        }
        expectHeight(400);
    });

    it("grows and shrinks below the cap and shrinks back down after overflowing", () => {
        render(tree({ maxHeight: 400 }));
        for (const [content, viewport] of [
            [120, 120],
            [250, 250],
            [900, 400],
            [1_000, 400],
            [180, 180],
            [0, 0],
            [90, 90],
        ]) {
            measure(content);
            expectHeight(viewport);
        }
    });

    it("remembers the latest raw height when the cap changes without another measurement", () => {
        const view = render(tree({ maxHeight: 400 }));
        measure(1_200);
        // This smaller raw height must still be remembered even though both
        // measurements produce the same 400px viewport.
        measure(900);
        view.rerender(tree({ maxHeight: 1_000 }));
        expectHeight(900);
        view.rerender(tree({ maxHeight: 1_500 }));
        expectHeight(900);
        view.rerender(tree({ maxHeight: 250 }));
        expectHeight(250);
        view.rerender(tree({ maxHeight: 700 }));
        expectHeight(700);
        measure(150);
        expectHeight(150);
        view.rerender(tree({ maxHeight: 1_000 }));
        expectHeight(150);
    });
});
