import { memo, useEffect, useMemo, useRef, useState } from "react";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import CodeIcon from "@mui/icons-material/Code";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import DeleteForeverRoundedIcon from "@mui/icons-material/DeleteForeverRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditIcon from "@mui/icons-material/Edit";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import WrapTextIcon from "@mui/icons-material/WrapText";
import { Box, IconButton, Stack } from "@mui/joy";
import { Socket } from "socket.io-client";

import { MessageBody } from "../../../../../../components/messageBody/MessageBody";
import { AppTooltip } from "../../../../../../components/ui/AppTooltip";
import { AuthorAvatar, AuthorName } from "../../../../../../components/ui/avatars/GenosAuthor";
import { Bubble, BubbleAuthor, BubbleMeta } from "../../../../../../components/ui/bubble";
import { EmojiPicker } from "../../../../../../components/ui/emoji/EmojiPicker";
import { ReactionTaskCommentEmojiDisplay } from "../../../../../../components/ui/emoji/ReactionTaskCommentEmojiDisplay";
import { TaskCommentEmojiReaction } from "../../../../../../components/ui/emoji/TaskCommentEmojiReaction";
import { ViaChip } from "../../../../../../components/ui/misc/ViaChip";
import { ForceDeleteDialog } from "../../../../../../components/ui/modal/ForceDeleteDialog";
import { MoreMenu, MoreMenuItem } from "../../../../../../components/ui/MoreMenu";
import { useAuth } from "../../../../../../context/authState";
import { ChatManagementState } from "../../../../../../hooks/chats/useChatManagement";
import {
    PinnableBubbleAction,
    useBubbleActionsPreference,
} from "../../../../../../hooks/common/bubbleActionsPreferenceState";
import { useBubbleStylePreference } from "../../../../../../hooks/common/bubbleStylePreferenceState";
import { useDoubleClickTodoPreference } from "../../../../../../hooks/common/doubleClickTodoPreferenceState";
import { useLatestRef } from "../../../../../../hooks/common/useLatestRef";
import { TeamManagementState } from "../../../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../../../hooks/common/useUIStateManagement";
import { useUndoableAction } from "../../../../../../hooks/common/useUndoableAction";
import { fmt, useTranslation } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import { channelService } from "../../../../../../services/channel/channelService";
import { forceDeleteComment } from "../../../../../../services/forceDelete";
import { g } from "../../../../../../theme/tokens";
import { UserProps } from "../../../../../../types/admin";
import { MessageProps, ThreadMessageProps } from "../../../../../../types/chat";
import { ReactionProps } from "../../../../../../types/common";
import { TaskCommentProps } from "../../../../../../types/tasks";
import {
    extractMMDDHHMMSSs,
    extractYYYYMMDDHHMM,
    getLocalCurrentTimestamp,
} from "../../../../../../utils/dateUtils";
import { siteUrl } from "../../../../../../utils/siteUrl";
import {
    BubblePinnedActions,
    PinnedBubbleAction,
} from "../../../../../chat/components/bubbles/BubblePinnedActions";
import { splitPinned } from "../../../../../chat/components/bubbles/bubblePinnedActionsHelpers";
import {
    MARK_DONE_ACTION,
    pinnedForFlagState,
    withMarkDone,
} from "../../../../../chat/components/bubbles/markDoneAction";
import { ModalRemindMe } from "../../../../../chat/components/modals/ModalRemindMe";
import { setTodoFromMessageBubble as requestTodoFromMessage } from "../../../../../chat/components/todo/addToTodoStore";
import { TodoHostLayerProvider } from "../../../../../chat/components/todo/TodoHostLayer";
import { useIsMessageFlagged } from "../../../../../chat/hooks/useIsMessageFlagged";
import { useMessageReminder } from "../../../../../chat/hooks/useMessageReminder";
import { formatReminderTime } from "../../../../../chat/utils/reminderPresets";
import { reportFlagFailure } from "../../../../../chat/utils/reportFlagFailure";
import type { QuestionOutcome } from "../../../../../inbox/services/agentQuestions";
import { useReportMenuItems } from "../../../../../safety/useReportMenuItem";
import {
    deleteTaskComment,
    deleteTaskCommentOnExit,
    taskCommentKey,
} from "../../../../services/deleteTaskComment";
import type { AiAsk, AiAskAction } from "../../../../services/taskAiAsks";
import { emitTaskTouched } from "../../../../services/taskEvents";
import type { TaskQuestion } from "../../../../services/taskQuestions";
import type { ViaApp, ViaKind } from "../../../../utils/viaSource";
import { TaskAiAskStrip } from "./TaskAiAskStrip";
import { TaskQuestionStrip } from "./TaskQuestionStrip";

type BodyBlock = {
    type?: string;
    content?: unknown;
    children?: BodyBlock[];
};

type TaskCommentBubbleProps = {
    useTEM: TeamManagementState;
    socket: Socket | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    comment: TaskCommentProps;
    currentProjectId?: number;
    currentProjectName?: string;
    /** Parent task's human-readable id ("<code>-<n>"), threaded down
     *  to the reaction emits so their derived activity broadcasts can
     *  stamp it onto the chat-activity-sidebar entry. Without this the
     *  activity item for a reaction falls back to "#<taskId>". */
    currentTaskDisplayId?: string | null;
    setIsInEdit: (value: boolean) => void;
    setEditTargetComment: (value: TaskCommentProps) => void;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    /** When true, render the bubble with the green focus palette so the
     * deep-link target stands out after navigation. Owned by
     * `TaskCommentList`, which derives it from the URL's `commentId`. */
    isFocused?: boolean;
    /** Click handler that updates the URL with this comment's deep
     * link, receiving the clicked comment's id. Optional so callers
     * that don't wire routing (none today, but keeps the bubble
     * reusable) get the original non-clickable behaviour. Taking the id
     * lets the list pass ONE stable callback to every row instead of a
     * fresh per-row closure — which is what lets `memo` skip untouched
     * bubbles during scroll. */
    onCommentClick?: (commentId: number) => void;
    /** App-relative deep-link path for this comment (same URL
     * `onCommentClick` navigates to), threaded from `TaskCommentList`.
     * Drives the more-menu's "Copy comment link" item; when absent the
     * item is hidden (mount without routing wired). */
    commentLink?: string;
    setTodoFromMessageBubble?: (
        todoFromMessageBubble: MessageProps | ThreadMessageProps | TaskCommentProps
    ) => void;
    /** Stacking level of the hosting surface, threaded down from
     * `TaskTabBlock` when the preview is UrlLinkModal-hosted. The
     * delete-confirm dialog derives its z from this so it opens ABOVE
     * the preview modal instead of invisibly behind it (the known
     * 10010-family bug). Absent on page-hosted mounts. */
    hostZIndex?: number;
    /** How this comment's latest write arrived, when it came through a connected
     *  AI app or an API key (MIP-1376): a chip in the header. Primitives, so the
     *  memo compare below stays exact. `viaName` is the owner's alone. */
    viaKind?: ViaKind;
    viaName?: string | null;
    /** The ask of an AI app this comment holds (MIP-4336). */
    aiAsk?: AiAsk;
    aiAskFailed?: boolean;
    onAiAsk?: (ask: AiAsk, action: AiAskAction) => Promise<void>;
    onSeeReply?: (commentId: number) => void;
    /** The official app behind a connected-app comment (MIP-1568); its mark replaces the chip. */
    viaApp?: ViaApp | null;
    /** The agent's question this comment is (MIP-3352): the decider answers under the text, the
     *  others read its state. Absent for an ordinary comment, and while the server has none. The
     *  list keeps the object stable until it changes, so the memo compare below stays exact. */
    question?: TaskQuestion;
    questionOutcome?: QuestionOutcome;
    onAnswerQuestion?: (question: TaskQuestion, answer: string | { text: string }) => void;
};

// A virtualized row must include its reaction chips in its first measured
// render, not grow after mounting. Share the empty value to avoid a second render.
const NO_REACTIONS: ReactionProps[] = [];

const TaskCommentBubbleImpl = (props: TaskCommentBubbleProps) => {
    const {
        socket,
        myself,
        setMyself,
        comment,
        currentProjectId,
        currentProjectName,
        currentTaskDisplayId,
        setIsInEdit,
        setEditTargetComment,
        useCM,
        useTEM,
        useUISM,
        isFocused = false,
        onCommentClick,
        commentLink,
        setTodoFromMessageBubble,
        hostZIndex,
        viaKind,
        viaName,
        aiAsk,
        aiAskFailed,
        onAiAsk,
        onSeeReply,
        viaApp,
        question,
        questionOutcome,
        onAnswerQuestion,
    } = props;

    const { t, locale } = useTranslation(withTasks);
    const { accessToken } = useAuth();
    const runUndoable = useUndoableAction();
    const { style } = useBubbleStylePreference();
    const isCompact = style === "compact";
    const { enabled: doubleClickTodoEnabled } = useDoubleClickTodoPreference();
    const { pinned } = useBubbleActionsPreference();
    // Hosts that thread their own handler keep it; anywhere else (the task page, the task
    // modal, a note preview) the request goes through the store and App's host (MIP-1434).
    const todoProjectId = currentProjectId ?? comment.projectId ?? null;
    const addToTodo = () =>
        (setTodoFromMessageBubble ?? requestTodoFromMessage)({
            ...comment,
            projectId: todoProjectId,
        });
    // A comment's flag is the flag on its mirror message (MIP-1434). Without a mirror id (a
    // comment this client just made, until the list is read again) there is nothing to flag.
    const messageId = comment.messageId ?? null;
    const isFlagged = useIsMessageFlagged(messageId);
    // "Remind me" is the flag with a time on it, and a message reminder on the mirror (MIP-1437).
    const reminder = useMessageReminder(messageId);
    const [openRemindMe, setOpenRemindMe] = useState(false);
    const [openForceDelete, setOpenForceDelete] = useState(false);
    const handleFlagClick = () => {
        if (!messageId) return;
        const action = isFlagged ? "unflag" : "flag";
        const done = isFlagged
            ? channelService.unflagMessage(messageId)
            : channelService.flagMessage(messageId);
        // The service has rolled the flag back by the time this runs; say why it did (MIP-1441).
        void done.catch((e) => reportFlagFailure(action, e, "TaskCommentBubble"));
    };
    // Finish the flag: kept as done (it moves to the history), unlike Remove flag.
    const handleMarkDoneClick = () => {
        if (!messageId) return;
        void channelService
            .completeFlag(messageId)
            .catch((e) => reportFlagFailure("complete", e, "TaskCommentBubble"));
    };
    const isSent = comment.senderId === myself.userId;
    // The commenter's name is live-resolved by the `<ResolvedUserName>`
    // leaf in the name slot (so a rename shows on existing comments) —
    // isolating that AvatarContext subscription to the leaf lets this
    // memoized bubble skip the periodic `teamMemberProfiles` churn.

    // Two date-parses; memoize so they don't run on every re-render.
    const isEdited = useMemo(
        () => extractMMDDHHMMSSs(comment.tsSent) !== extractMMDDHHMMSSs(comment.tsUpdated),
        [comment.tsSent, comment.tsUpdated]
    );
    // Rendered date label, also memoized (parses `tsSent`).
    const sentLabel = useMemo(() => extractYYYYMMDDHHMM(comment.tsSent), [comment.tsSent]);

    // Reaction handling
    const [showUnderBarOption, setShowUnderBarOption] = useState(false);
    const [reactions, setReactions] = useState<ReactionProps[]>(comment.reactions ?? NO_REACTIONS);
    const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
    const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null);
    // Per-bubble wrap toggles. Same CSS-class approach as the chat
    // message bubbles — class lives on a wrapper Box around the
    // preview, App.css drives the actual wrap/scroll behaviour.
    const [unwrapAll, setUnwrapAll] = useState<boolean>(false);
    const [unwrapCode, setUnwrapCode] = useState<boolean>(false);
    // Keeps the hover toolbar mounted while the ⋮ menu's portal is open
    // — the pointer leaves the bubble when it moves onto the dropdown,
    // and unmounting the toolbar would tear the open menu down with it
    // (same pattern as MessageBubble's isMoreMenuOpen).
    const [isMoreMenuOpen, setIsMoreMenuOpen] = useState<boolean>(false);
    // Keeps the quick-emoji row visible under the same condition as the
    // toolbar that hosts it, mirroring MessageBubble's combined
    // `showUnderBarOption` (which already ORs in its own more-menu flag).
    const showToolbarActions = showUnderBarOption || isMoreMenuOpen;
    const previewWrapClassName = useMemo(
        () =>
            [unwrapAll && "bn-unwrap-all", unwrapCode && "bn-unwrap-code"]
                .filter(Boolean)
                .join(" "),
        [unwrapAll, unwrapCode]
    );

    // Bind this comment's id onto the stable list-level handler. Kept
    // undefined when no handler is wired so the non-clickable visual
    // behaviour (default cursor, no onClick) is preserved.
    const handleCommentClick = useMemo(
        () => (onCommentClick ? () => onCommentClick(comment.commentId) : undefined),
        [onCommentClick, comment.commentId]
    );

    useEffect(() => {
        // A partial/local comment may omit reactions. Only an authoritative
        // array (including []) replaces an optimistic pick.
        if (comment.reactions) setReactions(comment.reactions);
    }, [comment]);

    // Toggles the picked emoji. Kept in a ref so only a pick runs it, not a
    // later change of the comment, the reactions or the socket.
    const toggleReactionRef = useLatestRef((selectedEmoji: string) => {
        const existingIndex = reactions.findIndex(
            (r) => r.emoji === selectedEmoji && r.sender.userId === myself.userId
        );
        if (existingIndex !== -1) {
            const updatedReactions = reactions.filter((_, idx) => idx !== existingIndex);
            setReactions(updatedReactions);
            if (socket) {
                socket.emit("task_comment_reaction", {
                    method_type: "DELETE",
                    team_id: myself.teamId,
                    project_id: currentProjectId,
                    project_name: currentProjectName,
                    task_id: comment.taskId,
                    display_id: currentTaskDisplayId,
                    comment_id: comment.commentId,
                    comment_body: comment.commentBody,
                    comment_sender_id: comment.senderId,
                    comment_sender_name: comment.senderName,
                    reaction_emoji: selectedEmoji,
                });
            }
        } else {
            setReactions([
                ...reactions,
                {
                    id: -1,
                    emoji: selectedEmoji,
                    sender: myself,
                    tsSent: getLocalCurrentTimestamp(),
                },
            ]);
            if (socket) {
                socket.emit("task_comment_reaction", {
                    method_type: "POST",
                    team_id: myself.teamId,
                    project_id: currentProjectId,
                    project_name: currentProjectName,
                    task_id: comment.taskId,
                    display_id: currentTaskDisplayId,
                    comment_id: comment.commentId,
                    comment_body: comment.commentBody,
                    comment_sender_id: comment.senderId,
                    comment_sender_name: comment.senderName,
                    reaction_emoji: selectedEmoji,
                });
            }
        }
        setSelectedEmoji(null);
    });

    useEffect(() => {
        if (selectedEmoji !== null) toggleReactionRef.current(selectedEmoji);
    }, [selectedEmoji, toggleReactionRef]);

    const boxRef = useRef<HTMLDivElement>(null);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [pickerTopPosition, setPickerTopPosition] = useState<number | string>("auto");
    const [pickerBottomPosition, setPickerBottomPosition] = useState<number | string>("auto");
    const [pickerRightPosition, setPickerRightPosition] = useState<number | string>("auto");
    const [pickerLeftPosition, setPickerLeftPosition] = useState<number | string>("auto");
    const [emojiPickerPositionCalculated, setEmojiPickerPositionCalculated] =
        useState<boolean>(false);

    useEffect(() => {
        if (showEmojiPicker) {
            const anchor = isCompact && toolbarRef.current ? toolbarRef.current : boxRef.current;
            if (!anchor) return;
            const rect = anchor.getBoundingClientRect();
            const viewportHeight = window.innerHeight;
            const viewportWidth = window.innerWidth;
            const pickerHeight = 435;
            const pickerWidth = 352;

            if (viewportHeight - rect.bottom > pickerHeight + 20) {
                setPickerTopPosition(rect.bottom + 10);
                setPickerBottomPosition("auto");
            } else if (rect.top > pickerHeight + 20) {
                setPickerTopPosition(rect.top - pickerHeight - 10);
                setPickerBottomPosition("auto");
            } else {
                setPickerTopPosition(20);
                setPickerBottomPosition("auto");
            }

            const desiredLeft = rect.right - pickerWidth;
            const leftPos = Math.max(20, Math.min(desiredLeft, viewportWidth - pickerWidth - 20));
            setPickerLeftPosition(leftPos);
            setPickerRightPosition("auto");
            setEmojiPickerPositionCalculated(true);
        }

        if (showEmojiPicker === false) {
            setEmojiPickerPositionCalculated(false);
        }
    }, [showEmojiPicker, isCompact]);

    // Empty-comment guard. The old check read
    // `commentBody[0].content.length`, which (a) crashed on comments
    // whose FIRST block is an image/file (those carry no `content`
    // array — possible since drag-and-drop into the comment editor) and
    // (b) would have hidden such comments even without the crash. A
    // comment is empty only when NO block carries anything: media
    // blocks ARE content, table blocks carry object content, nested
    // children are walked.
    const blockHasContent = (block: BodyBlock | null | undefined): boolean => {
        if (!block) return false;
        if (["image", "file", "video", "audio"].includes(block.type as string)) return true;
        if (Array.isArray(block.content) ? block.content.length > 0 : block.content != null) {
            return true;
        }
        return Array.isArray(block.children) && block.children.some(blockHasContent);
    };

    const reportItems = useReportMenuItems(
        isSent || !comment.senderId
            ? null
            : {
                  subject: "comment",
                  item: {
                      kind: "task_comment",
                      taskId: comment.taskId,
                      commentId: comment.commentId,
                  },
                  person: { userId: comment.senderId, userName: comment.senderName },
                  quote: { tsSent: comment.tsSent, body: comment.commentBody },
                  ...(hostZIndex !== undefined && { hostZIndex }),
              }
    );

    if (!comment.commentBody?.some?.(blockHasContent)) {
        return null;
    }

    // Quick-add emoji row (3 default picks + open-picker icon), placed
    // in the hover toolbar next to Edit/⋮ — mirroring MessageBubble's
    // `EmojiReaction` sitting alongside `BubbleMoreMenu`. The counted
    // reaction chips stay separate, in `reactionsDisplay` below.
    const quickEmojiReaction = (
        <TaskCommentEmojiReaction
            comment={comment}
            myself={myself}
            projectId={currentProjectId}
            projectName={currentProjectName}
            reactions={reactions}
            setReactions={setReactions}
            setShowEmojiPicker={setShowEmojiPicker}
            showUnderBarOption={showToolbarActions}
            socket={socket}
            taskDisplayId={currentTaskDisplayId}
        />
    );

    const editButton = (
        <AppTooltip title={t.tasks.comment.editTooltip}>
            <IconButton
                size="sm"
                sx={{
                    width: 28,
                    height: 28,
                    borderRadius: g.radius.md,
                    transition: "all 0.15s ease",
                    color: g.text.secondary,
                    background: "transparent",
                    "&:hover": {
                        background: g.warning.subtle,
                        color: g.warning.text,
                    },
                }}
                onClick={(e) => {
                    e.stopPropagation();
                    setIsInEdit(true);
                    setEditTargetComment(comment);
                }}
            >
                <EditIcon sx={{ fontSize: 16 }} />
            </IconButton>
        </AppTooltip>
    );

    const handleCopyLinkClick = async () => {
        if (!commentLink) return;
        try {
            await navigator.clipboard.writeText(siteUrl(commentLink));
        } catch (err) {
            console.error("Failed to copy link:", err);
        }
    };

    // Everything except edit lives in the ⋮ menu to keep the hover
    // toolbar down to two buttons. Delete stays own-comments-only. It has
    // no confirm: the comment leaves the list at once (`TaskCommentList`
    // hides `taskCommentKey`), a toast offers Undo, and only when that
    // window ends does the socket DELETE go out (`deleteTaskComment`). The
    // delete is a soft-delete server-side, and the `wsType: "task"`
    // broadcast it triggers is what refreshes every mounted list (host
    // preview, chat-thread Comments tab, modal) via the scoped
    // `task-touched` bus. The commit closes over the socket and the token,
    // not over this bubble, which unmounts the moment its row is hidden.
    const handleDeleteComment = () => {
        runUndoable({
            key: taskCommentKey(comment.taskId, comment.commentId),
            message: t.tasks.comment.deleted,
            errorMessage: t.tasks.comment.deleteFailedRestored,
            commit: () =>
                deleteTaskComment({
                    socket,
                    myself,
                    accessToken,
                    taskId: Number(comment.taskId),
                    commentId: Number(comment.commentId),
                    projectId: currentProjectId,
                    projectName: currentProjectName,
                    displayId: currentTaskDisplayId,
                }),
            onExit: () =>
                deleteTaskCommentOnExit(
                    accessToken,
                    Number(comment.taskId),
                    Number(comment.commentId)
                ),
        });
    };

    // Keys sorted alphabetically (case-insensitive) per `sort-keys`.
    const moreMenuItems: MoreMenuItem[] = [
        {
            // To READ AGAIN later, to remember what it says (MIP-1433's rule).
            active: isFlagged,
            icon: <FlagRoundedIcon sx={{ fontSize: 18 }} />,
            id: "flag",
            kind: "flag",
            label: isFlagged
                ? t.chat.messageActions.removeFlag
                : t.chat.messageActions.flagForLater,
            onClick: handleFlagClick,
            visible: messageId != null,
        },
        {
            // The flag with a time on it, so it sits with the flag. A set reminder shows its
            // time in the label, so the menu answers "when?" without opening the picker.
            active: reminder !== null,
            icon: <NotificationsActiveRoundedIcon sx={{ fontSize: 18 }} />,
            id: "remindMe",
            kind: "remindMe",
            label: reminder
                ? fmt(t.chat.messageActions.reminderSetFor, {
                      time: formatReminderTime(new Date(reminder.remindAt), locale),
                  })
                : t.chat.messageActions.remindMe,
            onClick: () => setOpenRemindMe(true),
            visible: messageId != null,
        },
        {
            // A comment that needs you to DO something. Same label, glyph and rule as on a
            // chat message: "Flag for later" is the one to read again (MIP-1433, MIP-1434).
            divider: true,
            icon: <ChecklistRoundedIcon sx={{ fontSize: 18 }} />,
            id: "addToTodo",
            kind: "addToTodo",
            label: t.chat.messageActions.addToTodo,
            onClick: addToTodo,
            visible: todoProjectId != null,
        },
        {
            icon: <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />,
            id: "copyLink",
            kind: "copyLink",
            label: t.tasks.comment.copyLink,
            onClick: handleCopyLinkClick,
            visible: !!commentLink,
        },
        {
            active: unwrapAll,
            icon: <WrapTextIcon sx={{ fontSize: 18 }} />,
            id: "unwrapAll",
            kind: "unwrapAll",
            label: unwrapAll ? t.tasks.comment.wrapAll : t.tasks.comment.unwrapAll,
            onClick: () => setUnwrapAll(!unwrapAll),
        },
        {
            active: unwrapCode,
            icon: <CodeIcon sx={{ fontSize: 18 }} />,
            id: "unwrapCode",
            kind: "unwrapCode",
            label: unwrapCode ? t.tasks.comment.wrapCode : t.tasks.comment.unwrapCode,
            onClick: () => setUnwrapCode(!unwrapCode),
        },
        {
            danger: true,
            icon: <DeleteOutlineIcon sx={{ fontSize: 18 }} />,
            id: "delete",
            kind: "delete",
            label: t.tasks.comment.deleteTooltip,
            onClick: handleDeleteComment,
            visible: isSent,
        },
        {
            // The real delete (MIP-1584): the author's own comment, no Undo.
            danger: true,
            icon: <DeleteForeverRoundedIcon sx={{ fontSize: 18 }} />,
            id: "forceDelete",
            kind: "delete",
            label: t.common.forceDelete.menu,
            onClick: () => setOpenForceDelete(true),
            visible: isSent,
        },
        ...reportItems,
    ];

    // The dropdown portals to document.body at zIndex 9999 — fine on
    // page mounts, but a UrlLinkModal-hosted preview (10020) would
    // cover it, so derive from the host's level when threaded down.
    // The actions pinned in Settings → Message actions sit on the toolbar, as on a chat
    // message; the rest stay in the menu (MIP-1434). Ones this bubble does not offer
    // (reply, flag, remind me, edit has its own button) are simply not there.
    // While the comment is flagged, Mark done takes the flag's toolbar slot and "Remove flag"
    // stays in the menu, whatever was pinned (the MIP-1423 rule, as on a chat message).
    const { pinnedItems, menuItems: menuOnlyItems } = splitPinned(
        moreMenuItems,
        pinnedForFlagState(pinned, isFlagged)
    );
    const markDone: PinnedBubbleAction | null =
        isFlagged && messageId
            ? {
                  icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 18 }} />,
                  id: MARK_DONE_ACTION,
                  label: t.chat.listItem.completeFlag,
                  onClick: handleMarkDoneClick,
              }
            : null;
    const pinnedActions: PinnedBubbleAction[] = withMarkDone(
        pinnedItems.map((item) => ({
            active: item.active,
            danger: item.danger,
            icon: item.icon,
            id: item.id as PinnableBubbleAction,
            label: item.label,
            onClick: item.onClick,
        })),
        markDone
    );
    // A Box, not a Fragment: the Stack around it clones its direct children to space them,
    // and a Fragment cannot take the props it adds.
    const moreMenu = (
        <Box sx={{ alignItems: "center", display: "flex", gap: 0.25 }}>
            <BubblePinnedActions actions={pinnedActions} />
            {menuOnlyItems.length > 0 && (
                <MoreMenu
                    items={menuOnlyItems}
                    placement="bottom-end"
                    zIndex={hostZIndex !== undefined ? hostZIndex + 1 : undefined}
                    onOpenChange={setIsMoreMenuOpen}
                />
            )}
        </Box>
    );

    const reactionsDisplay = (
        <Box onClick={(e) => e.stopPropagation()}>
            <ReactionTaskCommentEmojiDisplay
                comment={comment}
                myself={myself}
                projectId={currentProjectId}
                projectName={currentProjectName}
                reactions={reactions}
                setReactions={setReactions}
                socket={socket}
                taskDisplayId={currentTaskDisplayId}
            />
        </Box>
    );

    const commentBody = (
        // Each paragraph takes its direction from its own words, so English in the Arabic view
        // keeps its question mark at its end (MIP-4322).
        <Box
            className={previewWrapClassName || undefined}
            sx={{ "& p, & li": { unicodeBidi: "plaintext" } }}
        >
            <MessageBody
                key={`${comment.taskId}-${comment.commentId}-${comment.tsSent}`}
                content={comment.commentBody}
                customClassName="task-comment-preview"
                isSent={isSent}
                myself={myself}
                setMyself={setMyself}
                socket={socket}
                useCM={useCM}
                useTEM={useTEM}
                useUISM={useUISM}
            />
        </Box>
    );

    const header = (
        <Stack alignItems="center" direction="row" spacing={1}>
            <BubbleAuthor>
                <AuthorName fallbackName={comment.senderName} userId={comment.senderId} />
            </BubbleAuthor>
            <BubbleMeta>
                {isEdited ? `${sentLabel} ${t.chat.bubble.edited}` : sentLabel}
            </BubbleMeta>
            {viaKind && (
                <ViaChip source={{ kind: viaKind, name: viaName ?? null, app: viaApp ?? null }} />
            )}
        </Stack>
    );

    const senderAvatar = (
        <AuthorAvatar
            fallbackName={comment.senderName}
            showPulseDot={false}
            userId={comment.senderId}
        />
    );

    // One frame for both looks of the bubble-style preference. The toolbar
    // (quick emoji, edit, more menu) stays mounted while the ⋮ menu is open.
    // The keyed remount on `tsUpdated` is the bubble look's (as before).
    return (
        <Bubble
            key={isCompact ? undefined : `${comment.commentId}-${comment.tsUpdated}`}
            actionsOpen={showToolbarActions}
            avatar={senderAvatar}
            bodyOffset={isCompact ? 0.25 : 0.5}
            emphasis={isFocused ? "focused" : false}
            footer={reactionsDisplay}
            header={header}
            interactive={!!onCommentClick}
            layout={isCompact ? "compact" : "bubble"}
            rootRef={boxRef}
            side={isSent ? "sent" : "received"}
            toolbarRef={toolbarRef}
            wrapperSx={{ py: 0.5 }}
            actions={
                <Stack alignItems="center" direction="row" spacing={0.25}>
                    {quickEmojiReaction}
                    {editButton}
                    {moreMenu}
                </Stack>
            }
            overlay={
                <>
                    {emojiPickerPositionCalculated === true && (
                        <EmojiPicker
                            pickerBottomPosition={pickerBottomPosition}
                            pickerLeftPosition={pickerLeftPosition}
                            pickerRightPosition={pickerRightPosition}
                            pickerTopPosition={pickerTopPosition}
                            setSelectedEmoji={setSelectedEmoji}
                            setShowEmojiPicker={setShowEmojiPicker}
                            showEmojiPicker={showEmojiPicker}
                            useFixedPosition={true}
                        />
                    )}
                    {isSent && (
                        <ForceDeleteDialog
                            description={t.common.forceDelete.commentDescription}
                            hostZIndex={hostZIndex}
                            kind="comment"
                            open={openForceDelete}
                            title={t.common.forceDelete.commentTitle}
                            onClose={() => setOpenForceDelete(false)}
                            onConfirm={async () => {
                                const taskId = Number(comment.taskId);
                                const commentId = Number(comment.commentId);
                                await forceDeleteComment(accessToken, taskId, commentId);
                                // The server's delete is idempotent: the socket one tells the other
                                // viewers, and the touch re-reads every list on this page.
                                try {
                                    await deleteTaskComment({
                                        socket,
                                        myself,
                                        accessToken,
                                        taskId,
                                        commentId,
                                        projectId: currentProjectId,
                                        projectName: currentProjectName,
                                        displayId: currentTaskDisplayId,
                                    });
                                } catch {
                                    emitTaskTouched(taskId, "comment");
                                }
                            }}
                        />
                    )}
                    {messageId && (
                        // Opens above the preview modal a comment may be hosted in.
                        <TodoHostLayerProvider value={hostZIndex}>
                            <ModalRemindMe
                                description={t.chat.remindMe.descriptionComment}
                                open={openRemindMe}
                                remindAt={reminder?.remindAt}
                                onClose={() => setOpenRemindMe(false)}
                                onCommit={(at) => channelService.setReminder(messageId, at)}
                                onRemove={() => channelService.cancelReminder(messageId)}
                            />
                        </TodoHostLayerProvider>
                    )}
                </>
            }
            toolbarOnEdge
            onClick={handleCommentClick}
            onDoubleClick={doubleClickTodoEnabled ? addToTodo : undefined}
            onMouseEnter={() => setShowUnderBarOption(true)}
            onMouseLeave={() => setShowUnderBarOption(false)}
        >
            {commentBody}
            {aiAsk && onAiAsk && (
                <TaskAiAskStrip
                    ask={aiAsk}
                    failed={aiAskFailed === true}
                    onAct={onAiAsk}
                    onSeeReply={onSeeReply}
                />
            )}
            {question && onAnswerQuestion && (
                <TaskQuestionStrip
                    outcome={questionOutcome}
                    question={question}
                    onAnswer={onAnswerQuestion}
                />
            )}
        </Bubble>
    );
};

// Custom comparator mirroring `MessageBubble` — comments arrive as fresh
// objects only when their content/flags actually change (the list keys
// each row on `commentId + tsUpdated`), so a reference compare on
// `comment` is exact. The remaining props are primitives / stable
// setters. This lets the bubble skip re-render on parent-render churn
// and on the periodic `teamMemberProfiles` context flip (the sender name
// now subscribes in its own `<ResolvedUserName>` leaf).
const areEqual = (prev: TaskCommentBubbleProps, next: TaskCommentBubbleProps): boolean =>
    prev.comment === next.comment &&
    prev.isFocused === next.isFocused &&
    prev.commentLink === next.commentLink &&
    prev.onCommentClick === next.onCommentClick &&
    prev.hostZIndex === next.hostZIndex &&
    prev.viaKind === next.viaKind &&
    prev.viaName === next.viaName &&
    prev.aiAsk === next.aiAsk &&
    prev.aiAskFailed === next.aiAskFailed &&
    prev.onAiAsk === next.onAiAsk &&
    prev.onSeeReply === next.onSeeReply &&
    prev.viaApp === next.viaApp &&
    prev.question === next.question &&
    prev.questionOutcome === next.questionOutcome &&
    prev.onAnswerQuestion === next.onAnswerQuestion &&
    prev.currentProjectId === next.currentProjectId &&
    prev.currentProjectName === next.currentProjectName &&
    prev.currentTaskDisplayId === next.currentTaskDisplayId &&
    prev.myself.userId === next.myself.userId;

export const TaskCommentBubble = memo(TaskCommentBubbleImpl, areEqual);
