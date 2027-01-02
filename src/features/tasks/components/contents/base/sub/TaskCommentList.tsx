import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import CommentRoundedIcon from "@mui/icons-material/CommentRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import { Box, Button, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { useNavigate } from "react-router-dom";
import { Virtuoso, VirtuosoHandle } from "react-virtuoso";
import { Socket } from "socket.io-client";

import { AI_APP_MENTION_ID } from "../../../../../../components/editors/aiAppId";
import { ChatManagementState } from "../../../../../../hooks/chats/useChatManagement";
import { useBubbleStylePreference } from "../../../../../../hooks/common/bubbleStylePreferenceState";
import { TeamManagementState } from "../../../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../../../hooks/common/useUIStateManagement";
import { useUndoHidden } from "../../../../../../hooks/common/useUndoableAction";
import { TaskManagementState } from "../../../../../../hooks/tasks/useTaskManagement";
import { fmt, useTranslation } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import { UserProps } from "../../../../../../types/admin";
import { MessageProps, ThreadMessageProps } from "../../../../../../types/chat";
import { TaskCommentProps } from "../../../../../../types/tasks";
import { smoothScrollBehavior } from "../../../../../../utils/motion";
import { useFollowOwnOutput } from "../../../../../chat/hooks/useFollowOwnOutput";
import { FoldedLine } from "../../../../../safety/fold/FoldedLine";
import { useFoldedPeople, useOpenedFolds } from "../../../../../safety/fold/useFoldedPeople";
import {
    useRevealFocusedComment,
    useScrollToTaskCommentByCommentId,
} from "../../../../hooks/taskCommentHooks";
import { useTaskAiAsks } from "../../../../hooks/useTaskAiAsks";
import { useTaskQuestions } from "../../../../hooks/useTaskQuestions";
import { taskCommentKey } from "../../../../services/deleteTaskComment";
import { latestComments } from "../../../../utils/latestComments";
import { viaSourceOfComment } from "../../../../utils/viaSource";
import { TaskCommentBubble } from "./TaskCommentBubble";

// Render this many extra pixels of rows above/below the viewport —
// Virtuoso's always-on sliding window. Mirrors `MessageListRenderer`:
// comment bodies render the same message bodies (mostly plain-DOM now;
// only code/table bodies mount a BlockNote editor), so mounting rows
// off-screen keeps a normal short scroll smooth (it stays inside
// already-mounted+measured rows). Widening this into a large asymmetric
// pre-render window (top 1200 / bottom 600, PR #432) was tried and
// reverted for parity with chat — it didn't help the phone and only added
// mount cost — so this is back to the modest symmetric value.
const OVERSCAN_PX = 600;
const VIEWPORT_EXTENSION = { top: OVERSCAN_PX, bottom: OVERSCAN_PX };
const FILL_STYLE = { flex: 1, minHeight: 0 };

/** The hover toolbar floats above each row's top edge, and the scroller clips
 *  anything above its own top: a gap above the first row keeps that toolbar
 *  whole. Module-level so Virtuoso gets a stable component. */
const LIST_TOP_GAP_PX = 20;
const LIST_COMPONENTS = {
    Header: () => <div style={{ height: LIST_TOP_GAP_PX }} aria-hidden />,
};

type TaskCommentListProps = {
    socket: Socket | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    taskComments: TaskCommentProps[];
    setIsInEdit: (value: boolean) => void;
    setEditTargetComment: (value: TaskCommentProps) => void;
    useTEM: TeamManagementState;
    useUISM: UIStateManagementState;
    useCM: ChatManagementState;
    useTM: TaskManagementState;
    currentProjectId?: number | null;
    currentProjectName?: string | null;
    /** Parent task's human-readable id ("<code>-<n>"), threaded to
     *  each `TaskCommentBubble` so its reaction emits can carry the
     *  friendly id on the derived activity broadcast. */
    currentTaskDisplayId?: string | null;
    /** Optional cap on the rendered list height. Defaults to 800 to
     * match the prior in-line behaviour inside TaskTabBlock; chat
     * thread mounts pass a larger value so the list breathes. Ignored
     * when `fillContainer` is true (Virtuoso then fills the parent's
     * flex slot and owns scrolling on its own). */
    maxHeight?: number;
    /** When true, render Virtuoso as a `flex: 1` child that fills its
     * parent's height instead of using the line-count height heuristic.
     * The chat thread's "Comments" tab uses this so we get a single
     * native Virtuoso scroller (no double-scrolling outer wrapper). */
    fillContainer?: boolean;
    /** Builds the deep-link URL to navigate to when a comment is
     * clicked. Each parent supplies the URL shape that matches its
     * mount: chat-thread (`/workspace/chat/pm/...`) or task-panel
     * (`/workspace/tasks/project/...`). When omitted, comments are not
     * clickable and the bubble keeps its original visual behaviour. */
    commentLinkBuilder?: (commentId: number) => string;
    /** Comment id parsed from the URL's `comment/:commentId` segment,
     * scoped to this mount's URL shape by the parent. Bubble matching
     * this id renders in the focused palette, and Virtuoso scrolls it
     * into view. */
    focusedCommentId?: number;
    /** Which linked comment the page was already moved to, for a host that unmounts the list
     *  (tabs). Without it the list remembers for itself. */
    revealedRef?: React.MutableRefObject<string | undefined>;
    /** The list sits in a preview modal over another page (MIP-1755): a click on a comment does
     *  not move the page behind to it. */
    inModal?: boolean;
    setTodoFromMessageBubble?: (
        todoFromMessageBubble: MessageProps | ThreadMessageProps | TaskCommentProps
    ) => void;
    /** Hosting surface's stacking level, forwarded to each bubble so
     * its delete-confirm dialog stacks above a UrlLinkModal-hosted
     * preview. Supplied by the `TaskTabBlock` mount; the chat-thread
     * mount doesn't thread one (page-hosted default). */
    hostZIndex?: number;
};

/**
 * Virtuoso-driven comment list extracted from `TaskTabBlock` so the
 * chat thread's new "Comments" tab can mount the same UI without
 * dragging in the rest of the tab block (notes, attachments, modals).
 *
 * Rendering, scroll-to-bottom-on-new-comment behaviour and the empty
 * state mirror the original inline implementation byte-for-byte; the
 * empty state's icon container width was preserved so existing visual
 * regression snapshots stay green.
 */
export const TaskCommentList = ({
    socket,
    myself,
    setMyself,
    taskComments: allTaskComments,
    setIsInEdit,
    setEditTargetComment,
    useTEM,
    useUISM,
    useCM,
    currentProjectId,
    currentProjectName,
    currentTaskDisplayId,
    maxHeight = 800,
    fillContainer = false,
    commentLinkBuilder,
    focusedCommentId,
    revealedRef,
    inModal = false,
    setTodoFromMessageBubble,
    hostZIndex,
}: TaskCommentListProps) => {
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const { style: bubbleStyle } = useBubbleStylePreference();
    const navigate = useNavigate();
    const { t } = useTranslation(withTasks);

    // The agent questions among these comments (MIP-3352): one read for the task, not one per
    // bubble. Each question comment gets its own object, the others nothing.
    const firstTaskId = allTaskComments[0]?.taskId;
    const questions = useTaskQuestions(
        myself.teamId,
        firstTaskId == null ? undefined : Number(firstTaskId),
        allTaskComments.length
    );
    // The asks of an AI app among them (MIP-4336). The list itself is the signal to read again:
    // the server announces "edited" on a comment whose ask was seen or done.
    // A task where nothing asks reads nothing.
    const asking = useMemo(
        () =>
            JSON.stringify(allTaskComments.map((c) => c.commentBody)).includes(AI_APP_MENTION_ID),
        [allTaskComments]
    );
    const asks = useTaskAiAsks(
        firstTaskId == null || !asking ? undefined : Number(firstTaskId),
        allTaskComments
    );

    // A comment being deleted leaves the list at once while its Undo window is
    // open (the real DELETE goes out when it ends). Filtered here, ABOVE the
    // Virtuoso rows, not inside a bubble: hiding a bubble unmounts it, and the
    // delete must not hang on a component that is about to disappear. Returns
    // the SAME array when nothing is hidden, so Virtuoso sees no change.
    const hiddenKeys = useUndoHidden();
    const heldComments = useMemo(
        () =>
            allTaskComments.some((c) => hiddenKeys.has(taskCommentKey(c.taskId, c.commentId)))
                ? allTaskComments.filter(
                      (c) => !hiddenKeys.has(taskCommentKey(c.taskId, c.commentId))
                  )
                : allTaskComments,
        [allTaskComments, hiddenKeys]
    );

    // Only the latest comments until the reader asks for the older ones (MIP-4181). A link to
    // an older one shows them all. Per task: this list is reused across tasks.
    const shownTaskId = heldComments[0]?.taskId;
    const [view, setView] = useState(() => ({
        taskId: shownTaskId,
        openedAt: Date.now(),
        showAll: false,
    }));
    if (view.taskId !== shownTaskId) {
        setView({ taskId: shownTaskId, openedAt: Date.now(), showAll: false });
    }
    const latest = useMemo(
        () => latestComments(heldComments, view.openedAt),
        [heldComments, view.openedAt]
    );
    const linkedIsOlder =
        focusedCommentId != null &&
        latest !== heldComments &&
        !latest.some((c) => c.commentId === focusedCommentId) &&
        heldComments.some((c) => c.commentId === focusedCommentId);
    // Not in the same pass as a change of task: that one starts the view again.
    if (linkedIsOlder && !view.showAll && view.taskId === shownTaskId) {
        setView({ ...view, showAll: true });
    }
    const taskComments = view.showAll ? heldComments : latest;
    const olderCount = heldComments.length - taskComments.length;
    const virtuosoRef = useRef<VirtuosoHandle | null>(null);
    // A press shows the history from its start: the list would otherwise stay at the newest
    // comment, and the press would seem to have done nothing.
    const olderPressedRef = useRef(false);
    useEffect(() => {
        if (!olderPressedRef.current || !view.showAll) return;
        const timer = setTimeout(() => {
            olderPressedRef.current = false;
            virtuosoRef.current?.scrollToIndex({ index: 0, align: "start" });
        }, 300);
        return () => clearTimeout(timer);
    }, [view.showAll]);
    const olderButton = olderCount > 0 && (
        <Box sx={{ display: "flex", justifyContent: "center", flexShrink: 0, py: 0.5 }}>
            <Button
                color="neutral"
                data-testid="task-comments-older"
                size="sm"
                startDecorator={<ExpandLessRoundedIcon />}
                sx={{ "@media (pointer: coarse)": { minHeight: 44 } }}
                variant="outlined"
                onClick={() => {
                    olderPressedRef.current = true;
                    setView({ ...view, showAll: true });
                }}
            >
                {fmt(t.tasks.tabs.olderComments, { count: olderCount })}
            </Button>
        </Box>
    );

    // Scroll-time hover suppression (bubbles sliding under a stationary
    // cursor must not fire hover handlers — toolbar mounts, emotion style
    // recomputes). This used to thread an `isScrolling` boolean through
    // Virtuoso's `context` into `itemContent`, which re-rendered the ENTIRE
    // visible window twice per gesture (scroll start AND stop) — exactly at
    // momentum onset, competing with Virtuoso's own repositioning on a weak
    // phone. Now it's a class toggled IMPERATIVELY on the scroller (no React
    // state, no re-render); a CSS rule (`.comment-scrolling .comment-row`)
    // does the suppression. Touch/wheel still reach the scroller itself, so
    // scrolling is unaffected. Mirrors `MessageListRenderer`.
    const scrollerElRef = useRef<HTMLElement | null>(null);
    // Virtuoso tears down its scroll listeners when this callback changes.
    const handleScrollerRef = useCallback((el: HTMLElement | Window | null) => {
        scrollerElRef.current = el as HTMLElement | null;
    }, []);
    const handleIsScrolling = useCallback((scrolling: boolean) => {
        scrollerElRef.current?.classList.toggle("comment-scrolling", scrolling);
    }, []);

    // Keep the full measurement for a later cap change, but only put the viewport
    // height in state: measuring more offscreen rows of a long list must not
    // re-render the list when its viewport is already capped (MIP-3274).
    const measuredHeight = useRef(maxHeight);
    const [contentHeight, setContentHeight] = useState(maxHeight);
    const handleTotalListHeightChanged = useCallback(
        (height: number) => {
            measuredHeight.current = height;
            setContentHeight(Math.min(height, maxHeight));
        },
        [maxHeight]
    );
    useLayoutEffect(() => {
        setContentHeight(Math.min(measuredHeight.current, maxHeight));
    }, [maxHeight]);
    const cappedStyle = useMemo(
        () => ({ height: Math.min(contentHeight, maxHeight) }),
        [contentHeight, maxHeight]
    );
    // Same starting estimates as chat. A newest one-line comment must not be
    // probed as the size of every older, multi-paragraph comment.
    const defaultItemHeight = bubbleStyle === "compact" ? 48 : 80;

    // Auto-scroll to bottom on new comments via Virtuoso's native
    // `followOutput`. This coordinates the height-grow and scroll into
    // a single motion (no separate 300 ms timeout that produced a
    // visible two-step jump). Virtuoso only follows when the user is
    // already at the bottom, so reading an older comment isn't
    // interrupted by an incoming message.
    useScrollToTaskCommentByCommentId(
        virtuosoRef as React.RefObject<VirtuosoHandle>,
        taskComments,
        focusedCommentId
    );
    const ownRevealedRef = useRef<string | undefined>(undefined);
    const revealed = revealedRef ?? ownRevealedRef;
    useRevealFocusedComment(scrollerElRef, taskComments, focusedCommentId, revealed);

    // ...with one exception to "only when already at the bottom": a
    // comment *I* just posted always pulls the list down, even if I had
    // scrolled up to re-read something before typing it. The plain
    // unconditional `followOutput` this replaces left your own comment
    // off-screen in that case. See `resolveFollowOutput`.
    //
    // `resetKey` is the task these comments belong to (every row carries
    // it) so the pending-append flag can't survive into another task's
    // list — this component is reused across tasks without remounting.
    const followOutput = useFollowOwnOutput({
        getKey: useCallback((comment: TaskCommentProps) => String(comment.commentId), []),
        isOwn: useCallback(
            (comment: TaskCommentProps) => comment.senderId === myself.userId,
            [myself.userId]
        ),
        resetKey: String(taskComments[taskComments.length - 1]?.taskId ?? ""),
        rows: taskComments,
    });

    // ONE stable click handler shared by every row (bound to the row's
    // id inside the bubble). A fresh per-row closure here would defeat
    // `TaskCommentBubble`'s `memo` and re-render every visible row on any
    // parent render. Undefined when no link builder is wired so the
    // bubble keeps its non-clickable behaviour.
    const handleCommentClick = useCallback(
        (commentId: number) => {
            if (!commentLinkBuilder) return;
            // The person is looking at it: the address changes, the page stays (MIP-4148).
            if (firstTaskId != null) revealed.current = taskCommentKey(firstTaskId, commentId);
            navigate(commentLinkBuilder(commentId));
        },
        [commentLinkBuilder, navigate, firstTaskId, revealed]
    );
    const onCommentClick = commentLinkBuilder && !inModal ? handleCommentClick : undefined;

    // A comment of a person the reader blocks is one line until they open it.
    const isFolded = useFoldedPeople();
    const { opened, toggle: toggleFold } = useOpenedFolds();
    // Following a link to one of them is asking for it.
    useEffect(() => {
        if (firstTaskId == null || focusedCommentId == null) return;
        toggleFold([taskCommentKey(firstTaskId, focusedCommentId)], true);
    }, [firstTaskId, focusedCommentId, toggleFold]);

    // Hoisted out of the Virtuoso element into a stable `useCallback`
    // shared by both layout branches — Virtuoso re-renders every visible
    // row whenever `itemContent` changes identity, so an inline arrow
    // re-rendered the whole window on every list render.
    // "See reply": the comment that finished an ask, brought into view and marked for a moment.
    const [replyShown, setReplyShown] = useState<number | null>(null);
    const seeReply = useCallback(
        (commentId: number) => {
            const index = taskComments.findIndex((c) => Number(c.commentId) === commentId);
            if (index < 0) return;
            setReplyShown(commentId);
            virtuosoRef.current?.scrollToIndex({
                index,
                align: "center",
                behavior: smoothScrollBehavior(),
            });
        },
        [taskComments]
    );
    useEffect(() => {
        if (replyShown === null) return;
        const timer = setTimeout(() => setReplyShown(null), 2500);
        return () => clearTimeout(timer);
    }, [replyShown]);

    const itemContent = useCallback(
        (index: number) => {
            const comment = taskComments[index];
            const via = viaSourceOfComment(comment);
            const foldKey = taskCommentKey(comment.taskId, comment.commentId);
            const folded = isFolded(comment.senderId, comment.fromBlocked);
            const open = !folded || opened.has(foldKey);
            return (
                // `comment-row` carries two things (see App.css):
                //  - `contain: layout` bounds each row's reflow so Virtuoso's
                //    per-frame paddingTop rewrite during momentum scroll
                //    doesn't reflow every row's bubble internals.
                //  - under `.comment-scrolling` (toggled imperatively on the
                //    scroller while scrolling) it gets `pointer-events: none`,
                //    so bubbles sliding under a stationary cursor can't fire
                //    hover handlers. Wheel/touch still reach the scroller.
                <div
                    className="comment-row"
                    data-comment-focused={comment.commentId === focusedCommentId || undefined}
                >
                    {folded && (
                        <FoldedLine
                            name={comment.senderName}
                            open={open}
                            card
                            onToggle={(next) => toggleFold([foldKey], next)}
                        />
                    )}
                    {open && (
                        <TaskCommentBubble
                            key={`task-comment-${comment.commentId}-${comment.tsUpdated}`}
                            aiAsk={asks.byComment.get(Number(comment.commentId))}
                            comment={comment}
                            commentLink={commentLinkBuilder?.(comment.commentId)}
                            currentProjectId={currentProjectId ?? undefined}
                            currentProjectName={currentProjectName ?? undefined}
                            currentTaskDisplayId={currentTaskDisplayId ?? undefined}
                            hostZIndex={hostZIndex}
                            myself={myself}
                            question={questions.byComment.get(Number(comment.commentId))}
                            questionOutcome={questions.outcomes[Number(comment.commentId)]}
                            setEditTargetComment={setEditTargetComment}
                            setIsInEdit={setIsInEdit}
                            setMyself={setMyself}
                            setTodoFromMessageBubble={setTodoFromMessageBubble}
                            socket={socket}
                            useCM={useCM}
                            useTEM={useTEM}
                            useUISM={useUISM}
                            viaApp={via?.app}
                            viaKind={via?.kind}
                            viaName={via?.name}
                            aiAskFailed={
                                asks.failedId !== null &&
                                asks.byComment.get(Number(comment.commentId))?.askId ===
                                    asks.failedId
                            }
                            isFocused={
                                replyShown !== null
                                    ? Number(comment.commentId) === replyShown
                                    : comment.commentId === focusedCommentId
                            }
                            onAiAsk={asks.act}
                            onAnswerQuestion={questions.answer}
                            onCommentClick={onCommentClick}
                            onSeeReply={seeReply}
                        />
                    )}
                </div>
            );
        },
        [
            taskComments,
            isFolded,
            opened,
            toggleFold,
            commentLinkBuilder,
            currentProjectId,
            currentProjectName,
            currentTaskDisplayId,
            hostZIndex,
            focusedCommentId,
            myself,
            setEditTargetComment,
            setIsInEdit,
            setMyself,
            setTodoFromMessageBubble,
            socket,
            useCM,
            useTEM,
            useUISM,
            onCommentClick,
            questions.byComment,
            questions.outcomes,
            questions.answer,
            asks.byComment,
            asks.failedId,
            asks.act,
            replyShown,
            seeReply,
        ]
    );

    if (taskComments.length === 0) {
        return (
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    py: 4,
                    gap: 1,
                    ...(fillContainer && { flex: 1, minHeight: 0 }),
                }}
            >
                <Box
                    sx={{
                        width: 48,
                        height: 48,
                        borderRadius: "12px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
                        border: "1px dashed",
                        borderColor: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
                    }}
                >
                    <CommentRoundedIcon
                        sx={{
                            fontSize: 24,
                            color: isDark ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.25)",
                        }}
                    />
                </Box>
                <Typography
                    level="body-sm"
                    sx={{ color: isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.4)" }}
                >
                    {t.tasks.tabs.noComments}
                </Typography>
            </Box>
        );
    }

    // Two layout modes:
    //   - default (TaskTabBlock): a `mb: 2` block where Virtuoso takes
    //     a height computed from the comment payload (capped at
    //     `maxHeight`). The block sits above an editor inside the tab
    //     panel; the surrounding Sheet doesn't constrain height.
    //   - fillContainer (chat thread Comments tab): Virtuoso becomes
    //     a flex: 1 child so it owns the only scrollbar in the column.
    //     The wrapping Sheet/Box must enforce `flex: 1, minHeight: 0`.
    if (fillContainer) {
        return (
            <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                {olderButton}
                <Virtuoso
                    key={bubbleStyle}
                    ref={virtuosoRef}
                    atBottomThreshold={128}
                    atTopThreshold={64}
                    className={`custom-scrollbar-${isDark ? "dark" : "light"}`}
                    components={LIST_COMPONENTS}
                    defaultItemHeight={defaultItemHeight}
                    followOutput={followOutput}
                    increaseViewportBy={VIEWPORT_EXTENSION}
                    initialTopMostItemIndex={taskComments.length - 1}
                    isScrolling={handleIsScrolling}
                    itemContent={itemContent}
                    scrollerRef={handleScrollerRef}
                    style={FILL_STYLE}
                    totalCount={taskComments.length}
                    // Correct changed row heights before painting, as in chat.
                    skipAnimationFrameInResizeObserver
                />
            </Box>
        );
    }

    return (
        <Box sx={{ mb: 2 }}>
            {olderButton}
            <Virtuoso
                key={bubbleStyle}
                ref={virtuosoRef}
                atBottomThreshold={128}
                atTopThreshold={64}
                className={`custom-scrollbar-${isDark ? "dark" : "light"}`}
                components={LIST_COMPONENTS}
                defaultItemHeight={defaultItemHeight}
                followOutput={followOutput}
                increaseViewportBy={VIEWPORT_EXTENSION}
                initialTopMostItemIndex={taskComments.length - 1}
                isScrolling={handleIsScrolling}
                itemContent={itemContent}
                scrollerRef={handleScrollerRef}
                style={cappedStyle}
                totalCount={taskComments.length}
                totalListHeightChanged={handleTotalListHeightChanged}
                // Both the task pane/modal and the PM Comments tab need this.
                skipAnimationFrameInResizeObserver
            />
        </Box>
    );
};
