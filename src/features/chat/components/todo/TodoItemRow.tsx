import { useEffect, useMemo, useRef, useState } from "react";
import { PartialBlock } from "@blocknote/core";
import AddIcon from "@mui/icons-material/Add";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import SubdirectoryArrowRightRoundedIcon from "@mui/icons-material/SubdirectoryArrowRightRounded";
import { Box, Checkbox, IconButton, Input, Stack } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Socket } from "socket.io-client";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { Clickable } from "../../../../components/ui/Clickable";
import { ViaChip } from "../../../../components/ui/misc/ViaChip";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useUrlLinkModal } from "../../../../hooks/common/UrlLinkModalContext";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { fmt, useTranslation } from "../../../../i18n";
import { UserProps } from "../../../../types/admin";
import { TodoCategoryProps, TodoItemProps, TodoReminderProps } from "../../../../types/chat";
import { extractYYYYMMDDHHMM, getLocalTomorrowDate } from "../../../../utils/dateUtils";
import { smoothScrollBehavior } from "../../../../utils/motion";
import { viaSourceOfTodoItem } from "../../../tasks/utils/viaSource";
import { formatReminderTime } from "../../utils/reminderPresets";
import { formatCompletedAt } from "../../utils/todoCompletion";
import { ModalRemindMe } from "../modals/ModalRemindMe";
import { ModalCreateTaskFromTodo } from "./ModalCreateTaskFromTodo";
import { ModalTodoMoveToDay } from "./ModalTodoMoveToDay";
import { clearSentTitle } from "./titleLimit";
import { resolveTitleMentions, useTodoMentionPool } from "./titleMentionsHelpers";
import { renderTitleWithLinks } from "./titleRenderLinks";
import { TodoItemMoreMenu } from "./TodoItemMoreMenu";
import { TodoNotesEditor } from "./TodoNotesEditor";
import { useTodoTitleField } from "./useTodoTitleField";

interface TodoItemRowProps {
    item: TodoItemProps;
    categories: TodoCategoryProps[];
    // The owning group's day bucket (YYYY-MM-DD) — the deep-link URL for
    // this item is /workspace/todo/:localDate/item/:itemId.
    localDate: string;
    // Deep-link target: when it matches this row's itemId, the row is
    // tinted + ringed and scrolled into view so the user can tell which
    // todo the opened URL pointed at.
    highlightItemId?: number;
    // Direct children of this row. Empty on rows that are themselves
    // children (one-level nesting cap).
    subitems?: TodoItemProps[];
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    useTEM: TeamManagementState;
    useUISM: UIStateManagementState;
    useCM: ChatManagementState;
    socket: Socket | null;
    onToggleComplete: (itemId: number, isCompleted: boolean) => void;
    /** Resolves `false` when the server did not save the title. */
    onTitleCommit: (itemId: number, title: string) => void | Promise<boolean>;
    onNotesCommit: (itemId: number, notes: PartialBlock[] | null) => void;
    onCategoryChange: (itemId: number, categoryId: number | null) => void;
    onDelete: (itemId: number) => void;
    onCategoryCreate: (name: string) => Promise<TodoCategoryProps | undefined>;
    // Opens the manage-tags dialog from the tag picker (MIP-1652). Absent: the picker has no such row.
    onManageTags?: () => void;
    // Reminders. `reminderByItemId` is passed whole rather than per-row so
    // the recursive child rows below can read their own without the parent
    // re-deriving it. Absent on surfaces that don't wire reminders up, which
    // simply hides the menu item.
    reminderByItemId?: ReadonlyMap<number, TodoReminderProps>;
    onSetReminder?: (itemId: number, at: Date) => Promise<unknown>;
    onCancelReminder?: (itemId: number) => Promise<unknown>;
    // Append a new child under this row's parent (top-level row's
    // own item_id, or — when this row is itself a child rendered by
    // its own parent — undefined).
    onAddSubitem?: (parentItemId: number, title: string) => Promise<boolean | void>;
    // Carry this to-do over to tomorrow. Absent on surfaces that don't wire
    // the move up, which simply hides the menu item; the row itself hides it
    // on a to-do already on tomorrow, and on a subitem (whose day is its
    // parent's — see the menu prop).
    onMoveToTomorrow?: (itemId: number) => void;
    // Move this to a day picked in a calendar (MIP-3411). Absent on surfaces that don't wire it
    // up, which hides the menu item; the row also hides it on a subitem.
    onMoveToDay?: (itemId: number, localDate: string) => void;
}

const NOTES_SAVE_INTERVAL_MS = 2000;

// BlockNote refuses an empty initialContent array, so seed one empty
// paragraph when the item has no notes yet. We treat a body that's
// just this single empty paragraph as "no notes" on save, persisting
// null back to the server.
const EMPTY_NOTES_BODY: PartialBlock[] = [
    {
        type: "paragraph",
        props: { textColor: "default", textAlignment: "left", backgroundColor: "default" },
        content: [],
        children: [],
    },
];

const isEffectivelyEmpty = (body: PartialBlock[]): boolean => {
    if (body.length === 0) return true;
    if (body.length > 1) return false;
    const only = body[0];
    if (only.type !== "paragraph") return false;
    const content = only.content;
    if (!content) return true;
    if (Array.isArray(content) && content.length === 0) return true;
    return false;
};

const ensureNonEmpty = (body: PartialBlock[] | null | undefined): PartialBlock[] => {
    if (!body || body.length === 0) return EMPTY_NOTES_BODY;
    return body;
};

export const TodoItemRow = (props: TodoItemRowProps) => {
    const {
        item,
        categories,
        localDate,
        highlightItemId,
        subitems = [],
        myself,
        setMyself,
        useTEM,
        useUISM,
        useCM,
        socket,
        onToggleComplete,
        onTitleCommit,
        onNotesCommit,
        onCategoryChange,
        onDelete,
        onCategoryCreate,
        onManageTags,
        onAddSubitem,
        onMoveToTomorrow,
        onMoveToDay,
        reminderByItemId,
        onSetReminder,
        onCancelReminder,
    } = props;

    const isChild = item.parentItemId !== null;
    const via = viaSourceOfTodoItem(item);
    // Offered only where it would actually do something: a to-do already on
    // tomorrow has nowhere to go, and a subitem's day is its parent's (the
    // server refuses a lone child), so the action lives on the parent's row.
    const canMoveToTomorrow =
        Boolean(onMoveToTomorrow) && !isChild && localDate !== getLocalTomorrowDate();

    // Any day but its own: a to-do already on tomorrow can still go further. A subitem's day
    // is its parent's, so the action lives on the parent's row.
    const canMoveToDay = Boolean(onMoveToDay) && !isChild;

    const { mode } = useColorScheme();
    const { t, locale } = useTranslation();
    const isDark = mode === "dark";
    // Drives where the notes / add-subitem actions live: inline icons on
    // desktop, ⋮ menu items on a phone. Same 900px breakpoint the pane uses.
    const isMobile = useIsMobile();

    // null outside the app's UrlLinkModalProvider; passed to
    // renderTitleWithLinks so internal title links open as a preview modal.
    const urlLinkModal = useUrlLinkModal();

    const [title, setTitle] = useState(item.title);
    // Read mode renders the title with clickable links; clicking the text
    // flips to an editable <Input> (an <input> can't host clickable links).
    const [isEditingTitle, setIsEditingTitle] = useState(false);
    // Set on Escape so the blur that follows restores instead of committing.
    const skipTitleCommitRef = useRef(false);
    // A title the server did not save: the editor is open again with it, and
    // the saved title must not be copied over it. No focus is taken, so a
    // save that keeps failing cannot hold the person in the field.
    const unsavedTitleRef = useRef(false);
    const [titleUnsaved, setTitleUnsaved] = useState(false);
    const keepUnsavedTitle = (unsaved: boolean) => {
        unsavedTitleRef.current = unsaved;
        setTitleUnsaved(unsaved);
    };
    // Only the latest commit's answer counts.
    const commitSeqRef = useRef(0);
    const commitTitle = async (next: string) => {
        keepUnsavedTitle(false);
        const seq = ++commitSeqRef.current;
        if ((await onTitleCommit(item.itemId, next)) !== false) return;
        if (seq !== commitSeqRef.current) return;
        keepUnsavedTitle(true);
        setTitle(next);
        setIsEditingTitle(true);
    };
    // Default to expanded when the item ships with actual notes content
    // (i.e. not just the placeholder empty paragraph) so the user sees
    // them without an extra click. Empty notes stay collapsed.
    const [notesExpanded, setNotesExpanded] = useState(
        () => !isEffectivelyEmpty(item.notes ?? [])
    );
    const [notesBody, setNotesBody] = useState<PartialBlock[]>(() => ensureNonEmpty(item.notes));
    const notesDirtyRef = useRef(false);

    const isHighlighted = highlightItemId != null && item.itemId === highlightItemId;

    // Copy-link feedback: flips the tooltip to "Link copied" briefly.
    const [linkCopied, setLinkCopied] = useState(false);
    // "Create task from this to-do" modal (top-level rows only).
    const [createTaskOpen, setCreateTaskOpen] = useState(false);
    // "Remind me about this to-do" picker.
    const [remindMeOpen, setRemindMeOpen] = useState(false);
    // "Move to a day…" calendar.
    const [moveToDayOpen, setMoveToDayOpen] = useState(false);
    const reminder = reminderByItemId?.get(item.itemId) ?? null;
    // "Reminder: 15:00" — one string for both places that say it (the row's
    // bell tooltip and the ⋮ menu's label), so the two can't disagree about
    // a time the user is relying on.
    const reminderLabel = reminder
        ? fmt(t.chat.todoPane.remindMe.setFor, {
              time: formatReminderTime(new Date(reminder.remindAt), locale),
          })
        : null;
    // Hidden on a completed row: the server refuses a reminder for a to-do
    // already ticked off, so offering it would be a promise we know would be
    // broken. Ticking the row off cancels any pending one (`useTodoGroups`).
    const canRemind = Boolean(onSetReminder && onCancelReminder && !item.isCompleted);
    const linkCopiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        return () => {
            if (linkCopiedTimerRef.current) clearTimeout(linkCopiedTimerRef.current);
        };
    }, []);
    const handleCopyLink = async () => {
        const url = `${window.location.origin}/workspace/todo/${localDate}/item/${item.itemId}`;
        try {
            await navigator.clipboard.writeText(url);
            setLinkCopied(true);
            if (linkCopiedTimerRef.current) clearTimeout(linkCopiedTimerRef.current);
            linkCopiedTimerRef.current = setTimeout(() => setLinkCopied(false), 1500);
        } catch {
            // Clipboard unavailable (permissions/insecure context) — the
            // tooltip simply doesn't flip; nothing else to do.
        }
    };

    // Center the deep-link target once it's rendered. The small delay
    // defers past Virtuoso mounting the group row (ToDoPane scrolls the
    // group into the viewport first; this fine-positions the item).
    const rootRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (!isHighlighted) return;
        const id = setTimeout(() => {
            rootRef.current?.scrollIntoView({ behavior: smoothScrollBehavior(), block: "center" });
        }, 120);
        return () => clearTimeout(id);
    }, [isHighlighted]);

    // Subitem add: a small inline input that the user opens with the
    // "+ subitem" button. Only meaningful on top-level rows; children
    // never render the affordance (one-level nesting cap).
    const [subitemAddOpen, setSubitemAddOpen] = useState(false);
    const [newSubitemTitle, setNewSubitemTitle] = useState("");
    const addingSubitemRef = useRef(false);
    const handleAddSubitem = async () => {
        const t = newSubitemTitle.trim();
        if (!t || !onAddSubitem || addingSubitemRef.current) return;
        addingSubitemRef.current = true;
        try {
            if ((await onAddSubitem(item.itemId, t)) !== false) {
                setNewSubitemTitle((current) => clearSentTitle(current, newSubitemTitle));
            }
            // Keep the input open so the user can rapid-add several.
        } finally {
            addingSubitemRef.current = false;
        }
    };

    // Sync local state when the item is refreshed from the server.
    useEffect(() => {
        if (!unsavedTitleRef.current) setTitle(item.title);
    }, [item.title]);
    useEffect(() => {
        setNotesBody(ensureNonEmpty(item.notes));
    }, [item.notes]);

    // The title editor and the sub-item adder are the same title field as every
    // other to-do title input (paste-to-link, the @/# picker). Neither exists
    // until the user opens it, so a closed one does no matching work.
    const titleField = useTodoTitleField({
        value: title,
        setValue: setTitle,
        enabled: isEditingTitle,
        onKeyDown: (e) => {
            // Enter commits (blur fires onTitleCommit); Escape cancels and
            // restores the last-saved title. Both just blur: onBlur owns the
            // commit/restore logic.
            if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
            } else if (e.key === "Escape") {
                e.preventDefault();
                skipTitleCommitRef.current = true;
                e.currentTarget.blur();
            }
        },
    });
    const subitemField = useTodoTitleField({
        value: newSubitemTitle,
        setValue: setNewSubitemTitle,
        enabled: subitemAddOpen,
        onKeyDown: (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                handleAddSubitem();
            } else if (e.key === "Escape") {
                setSubitemAddOpen(false);
                setNewSubitemTitle("");
            }
        },
    });

    // Read mode: re-resolve the saved title's tokens against the pool. Free
    // for a title with no "@"/"#" in it — the matcher bails before sorting.
    const pool = useTodoMentionPool();
    const titleMentionSpans = useMemo(() => resolveTitleMentions(title, pool), [title, pool]);

    // Periodic notes auto-save while expanded — mirrors the prior
    // TodoBubble cadence (was 3s for the whole-day doc; tighter here
    // since each item is small). An "effectively empty" body (single
    // empty paragraph or [] ) persists as null so the row carries no
    // notes server-side.
    useEffect(() => {
        if (!notesExpanded) return;
        const id = setInterval(() => {
            if (notesDirtyRef.current) {
                notesDirtyRef.current = false;
                onNotesCommit(item.itemId, isEffectivelyEmpty(notesBody) ? null : notesBody);
            }
        }, NOTES_SAVE_INTERVAL_MS);
        return () => clearInterval(id);
    }, [notesExpanded, notesBody, item.itemId, onNotesCommit]);

    const flushNotesIfDirty = () => {
        if (notesDirtyRef.current) {
            notesDirtyRef.current = false;
            onNotesCommit(item.itemId, isEffectivelyEmpty(notesBody) ? null : notesBody);
        }
    };

    // Shared by the inline icon buttons (desktop) and the ⋮ menu items
    // (mobile), so both entry points behave identically — in particular
    // the flush-before-collapse, which the 3s autosave above relies on:
    // it stops running the moment `notesExpanded` goes false, so an
    // unsaved edit would be lost without this.
    const handleToggleNotes = () => {
        if (notesExpanded) flushNotesIfDirty();
        setNotesExpanded((v) => !v);
    };
    const handleToggleSubitemAdd = () => setSubitemAddOpen((v) => !v);

    // Purple accent family, matching the pane's header/footer styling.
    const accentBg = isDark
        ? "rgba(var(--gp-brandalt-400-rgb), 0.14)"
        : "rgba(var(--gp-brand-700-rgb), 0.08)";
    const accentRing = isDark
        ? "rgba(var(--gp-brandalt-400-rgb), 0.6)"
        : "rgba(var(--gp-brand-700-rgb), 0.45)";

    return (
        <Box
            ref={rootRef}
            sx={{
                borderRadius: "8px",
                px: 1,
                py: 0.75,
                // Tint the row while it's the deep-link target or being
                // edited so the user can tell which todo is active; the
                // ring is reserved for the URL target (unmistakable even
                // next to hover/edit tints).
                background: isHighlighted || isEditingTitle ? accentBg : undefined,
                boxShadow: isHighlighted ? `inset 0 0 0 1.5px ${accentRing}` : undefined,
                "&:hover": {
                    background:
                        isHighlighted || isEditingTitle
                            ? accentBg
                            : isDark
                              ? "rgba(255,255,255,0.03)"
                              : "rgba(0,0,0,0.02)",
                },
            }}
        >
            {/* position: relative — anchors the title editor's @/# menu and
                hosts its token highlight overlay. */}
            <Stack
                ref={titleField.anchorRef}
                alignItems="center"
                direction="row"
                spacing={1}
                sx={{ position: "relative" }}
            >
                <Checkbox
                    checked={item.isCompleted}
                    size="sm"
                    // A 44 px hit area on a phone (a 16 px target + 14 px each side); the box looks the same.
                    sx={{ "& .MuiCheckbox-action": { inset: { xs: "-14px", sm: 0 } } }}
                    onChange={(e) => onToggleComplete(item.itemId, e.target.checked)}
                />
                {titleField.layer}
                {isEditingTitle ? (
                    <Input
                        {...titleField.inputProps}
                        placeholder={t.chat.todoPane.untitled}
                        size="sm"
                        variant="plain"
                        sx={{
                            flex: 1,
                            fontSize: "0.9rem",
                            // Sit flush with the row — no border/background chrome.
                            background: "transparent",
                            minHeight: 0,
                            py: 0,
                            "& input": {
                                px: 0,
                                textDecoration: item.isCompleted ? "line-through" : undefined,
                                opacity: item.isCompleted ? 0.55 : 1,
                            },
                        }}
                        autoFocus={!titleUnsaved}
                        onBlur={() => {
                            setIsEditingTitle(false);
                            if (skipTitleCommitRef.current) {
                                skipTitleCommitRef.current = false;
                                keepUnsavedTitle(false);
                                setTitle(item.title);
                            } else if (title !== item.title) {
                                void commitTitle(title);
                            } else {
                                keepUnsavedTitle(false);
                            }
                        }}
                    />
                ) : (
                    <Clickable
                        sx={{
                            flex: 1,
                            fontSize: "0.9rem",
                            lineHeight: 1.5,
                            cursor: "text",
                            wordBreak: "break-word",
                            textDecoration: item.isCompleted ? "line-through" : undefined,
                            opacity: item.isCompleted ? 0.55 : 1,
                            color: title
                                ? undefined
                                : isDark
                                  ? "rgba(255,255,255,0.4)"
                                  : "rgba(0,0,0,0.4)",
                        }}
                        onActivate={() => setIsEditingTitle(true)}
                    >
                        {title
                            ? renderTitleWithLinks(
                                  title,
                                  urlLinkModal,
                                  titleMentionSpans,
                                  myself.userId,
                                  isDark
                              )
                            : t.chat.todoPane.untitled}
                    </Clickable>
                )}
                {/* Written last by a connected AI app or an API key (MIP-1488).
                    Absent for anything the member typed. Fixed-size and after the
                    title, so the title keeps the room and nothing shifts. */}
                {via && (
                    <Box sx={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
                        <ViaChip compact={isMobile} size="sm" source={via} />
                    </Box>
                )}
                {/* A reminder is a promise made about this row, and the only
                    thing that said so lived inside a ⋮ menu that is closed
                    by default — so a resting list looked identical whether
                    a to-do was coming back on its own or not. The bell is
                    the same icon the menu item uses, on purpose, and its
                    tooltip carries the WHEN.
                    Not a button, unlike every other icon in this row: it
                    reports rather than acts. Changing or removing the
                    reminder stays in the menu, so there is still one place
                    that owns it. */}
                {reminderLabel && (
                    <AppTooltip title={reminderLabel}>
                        <Box
                            aria-label={reminderLabel}
                            role="img"
                            sx={{
                                flexShrink: 0,
                                display: "flex",
                                alignItems: "center",
                                // The pane's own accent, so it reads as this
                                // feature's mark rather than a warning.
                                color: isDark
                                    ? "rgba(var(--gp-brandalt-400-rgb), 0.85)"
                                    : "rgba(var(--gp-brand-700-rgb), 0.8)",
                                // A ticked-off row keeps the muted, struck
                                // treatment of its title: the reminder is
                                // moot and will be retired unfired.
                                opacity: item.isCompleted ? 0.45 : 1,
                            }}
                        >
                            <NotificationsActiveRoundedIcon sx={{ fontSize: 15 }} />
                        </Box>
                    </AppTooltip>
                )}
                {/* When this was completed. `tsCompletedAt` was already
                    persisted and serialized server-side but never
                    surfaced, so "what did I finish today?" was
                    unanswerable from the list — the whole reason the
                    Completed Today tab exists.
                    Date AND time, because the group's own date is when
                    the work was PLANNED: on the All tab an item ticked
                    off days later would otherwise show a clock time with
                    nothing to anchor it to. The tooltip carries the full
                    timestamp including the year. */}
                {item.isCompleted && item.tsCompletedAt && (
                    <AppTooltip
                        title={fmt(t.chat.todoPane.completedTooltip, {
                            time: extractYYYYMMDDHHMM(item.tsCompletedAt),
                        })}
                    >
                        <Box
                            sx={{
                                flexShrink: 0,
                                fontSize: "0.7rem",
                                fontVariantNumeric: "tabular-nums",
                                whiteSpace: "nowrap",
                                color: isDark ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.35)",
                            }}
                        >
                            {formatCompletedAt(item.tsCompletedAt, locale)}
                        </Box>
                    </AppTooltip>
                )}
                {/* Notes toggle and "+ subitem" are inline on desktop only —
                    on a phone they'd make four-plus icons compete with the
                    title for a narrow row, so they move into the ⋮ menu
                    (passed as props below) and render nowhere else. */}
                {!isMobile && (
                    <AppTooltip
                        title={
                            notesExpanded
                                ? t.chat.todoPane.collapseNotes
                                : t.chat.todoPane.expandNotes
                        }
                    >
                        <IconButton
                            size="sm"
                            sx={{ borderRadius: "6px" }}
                            variant="plain"
                            onClick={handleToggleNotes}
                        >
                            {notesExpanded ? (
                                <ExpandLessRoundedIcon sx={{ fontSize: 18 }} />
                            ) : (
                                <ExpandMoreRoundedIcon sx={{ fontSize: 18 }} />
                            )}
                        </IconButton>
                    </AppTooltip>
                )}
                {/* "+ subitem" only on top-level rows. */}
                {!isMobile && !isChild && onAddSubitem && (
                    <AppTooltip title={t.chat.todoPane.addSubitem}>
                        <IconButton
                            size="sm"
                            sx={{ borderRadius: "6px" }}
                            variant="plain"
                            onClick={handleToggleSubitemAdd}
                        >
                            <SubdirectoryArrowRightRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                    </AppTooltip>
                )}
                {/* Secondary actions (copy link / tag / delete) live behind
                    one ⋮ menu — five inline icons per row was too noisy. */}
                <TodoItemMoreMenu
                    categories={categories}
                    currentCategoryId={item.categoryId}
                    isChild={isChild}
                    linkCopied={linkCopied}
                    notesExpanded={notesExpanded}
                    reminderLabel={reminderLabel}
                    onCopyLink={handleCopyLink}
                    onCreateCategory={onCategoryCreate}
                    onCreateTask={() => setCreateTaskOpen(true)}
                    onDelete={() => onDelete(item.itemId)}
                    onManageTags={onManageTags}
                    onMoveToDay={canMoveToDay ? () => setMoveToDayOpen(true) : undefined}
                    onRemindMe={canRemind ? () => setRemindMeOpen(true) : undefined}
                    onSelectCategory={(categoryId) => onCategoryChange(item.itemId, categoryId)}
                    onToggleNotes={isMobile ? handleToggleNotes : undefined}
                    onAddSubitem={
                        isMobile && !isChild && onAddSubitem ? handleToggleSubitemAdd : undefined
                    }
                    onMoveToTomorrow={
                        canMoveToTomorrow ? () => onMoveToTomorrow!(item.itemId) : undefined
                    }
                />
                {/* Mounted only while open, like the reminder picker. */}
                {moveToDayOpen && onMoveToDay && (
                    <ModalTodoMoveToDay
                        currentDay={localDate}
                        open={moveToDayOpen}
                        onClose={() => setMoveToDayOpen(false)}
                        onPick={(day) => onMoveToDay(item.itemId, day)}
                    />
                )}
                {/* Mounted only while open, like the task modal above. */}
                {remindMeOpen && onSetReminder && onCancelReminder && (
                    <ModalRemindMe
                        description={t.chat.todoPane.remindMe.description}
                        open={remindMeOpen}
                        remindAt={reminder?.remindAt}
                        onClose={() => setRemindMeOpen(false)}
                        onCommit={(at) => onSetReminder(item.itemId, at)}
                        onRemove={() => onCancelReminder(item.itemId)}
                    />
                )}
                {/* Mounted only while open so the project fetch inside
                    fires per use, not once per rendered to-do row. */}
                {createTaskOpen && (
                    <ModalCreateTaskFromTodo
                        myself={myself}
                        open={createTaskOpen}
                        todoNotes={item.notes}
                        todoTitle={item.title}
                        // Resolves each project option's avatar from its
                        // PM chat, matching the task-side pickers.
                        useCM={useCM}
                        onClose={() => setCreateTaskOpen(false)}
                    />
                )}
            </Stack>
            {notesExpanded && (
                <Box
                    sx={{
                        mt: 0.5,
                        mx: 0,
                        borderRadius: "8px",
                        borderColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)",
                        overflow: "hidden",
                        // BnTodoPreview ships with px: "10px" + BlockNote's
                        // own gutter — together they leave the cursor
                        // floating a long way from the border. Trim both
                        // down to a single small inset so there's breathing
                        // room without wasting horizontal space.
                        "& .bn-editor": { paddingInline: "16px" },
                        "& [class*='-todo-item-notes-']": { px: "24px" },
                    }}
                >
                    <TodoNotesEditor
                        body={notesBody}
                        myself={myself}
                        setMyself={setMyself}
                        socket={socket}
                        useCM={useCM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                        setBody={(b) => {
                            setNotesBody(b);
                        }}
                        onEdited={() => {
                            notesDirtyRef.current = true;
                        }}
                    />
                </Box>
            )}

            {/* Subitems: render children indented under the parent
                row. Each child is a TodoItemRow with no subitems of its
                own (one-level cap) and no add-subitem affordance. */}
            {!isChild && (subitems.length > 0 || subitemAddOpen) && (
                <Box
                    sx={{
                        pl: 3,
                        ml: 1,
                        borderLeft: "2px solid",
                        borderColor: isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)",
                    }}
                >
                    {subitems.map((child) => (
                        <TodoItemRow
                            key={child.itemId}
                            categories={categories}
                            highlightItemId={highlightItemId}
                            item={child}
                            localDate={localDate}
                            myself={myself}
                            reminderByItemId={reminderByItemId}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={useCM}
                            useTEM={useTEM}
                            useUISM={useUISM}
                            onCancelReminder={onCancelReminder}
                            onCategoryChange={onCategoryChange}
                            onCategoryCreate={onCategoryCreate}
                            onDelete={onDelete}
                            onManageTags={onManageTags}
                            onNotesCommit={onNotesCommit}
                            onSetReminder={onSetReminder}
                            onTitleCommit={onTitleCommit}
                            onToggleComplete={onToggleComplete}
                        />
                    ))}

                    {subitemAddOpen && (
                        // position: relative — anchors the @/# menu.
                        <Stack
                            ref={subitemField.anchorRef}
                            alignItems="center"
                            direction="row"
                            spacing={1}
                            sx={{ mt: 0.25, px: 1, position: "relative" }}
                        >
                            {subitemField.layer}
                            <Input
                                {...subitemField.inputProps}
                                placeholder={t.chat.todoPane.addSubitemPlaceholder}
                                size="sm"
                                variant="plain"
                                sx={{
                                    flex: 1,
                                    fontSize: "0.85rem",
                                    "& input": { px: 0 },
                                }}
                                autoFocus
                            />
                            {newSubitemTitle.trim() && (
                                <IconButton
                                    size="sm"
                                    sx={{ borderRadius: "6px" }}
                                    variant="soft"
                                    onClick={handleAddSubitem}
                                >
                                    <AddIcon sx={{ fontSize: 16 }} />
                                </IconButton>
                            )}
                        </Stack>
                    )}
                </Box>
            )}
        </Box>
    );
};
