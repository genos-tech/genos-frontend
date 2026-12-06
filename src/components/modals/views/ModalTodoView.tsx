import { useEffect, useMemo, useRef, useState } from "react";
import { Box, Typography } from "@mui/joy";
import { Socket } from "socket.io-client";

import { loadTodoGroups } from "../../../features/chat/components/todo/services/loadTodoGroups";
import { ToDoPane } from "../../../features/chat/ToDoPane";
import { ChatManagementState } from "../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../hooks/common/useUIStateManagement";
import { UseTodoGroupsState } from "../../../hooks/useTodoGroups";
import { useTranslation } from "../../../i18n";
import { UserProps } from "../../../types/admin";
import { TodoTarget } from "../../../utils/parseInternalUrl";

type ModalTodoViewProps = {
    target: TodoTarget;
    onClose: () => void;
    accessToken: string | null;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    useTEM: TeamManagementState;
    useUISM: UIStateManagementState;
    useCM: ChatManagementState;
    useTG: UseTodoGroupsState;
    /** The layer the modal sits at, so the pane's dialogs open above it. */
    hostZIndex?: number;
};

// Renders the todo pane for a /workspace/todo/:localDate[/item/:itemId]
// deep link — or, when the target has no `localDate` (MIP-1044: the quick-open
// shortcut, the sidebar button, the service switcher), for the whole list:
// nothing to look up, so it shows the pane straight away. Unlike ModalTaskView this is NOT a snapshot: it renders
// against the shared `useTG`, so edits made in the modal go through the
// same optimistic mutators and stay in sync with the main pane.
//
// What IS modal-local is the All/Incomplete filter: it's initialized
// from the target item's completion (a completed item is invisible on
// the Incomplete tab, so its link must open on All) and the chips write
// a local state, never the host page's global
// `useCM.showOnlyInCompleteTodos`.
export const ModalTodoView = (props: ModalTodoViewProps) => {
    const {
        target,
        accessToken,
        myself,
        setMyself,
        socket,
        useTEM,
        useUISM,
        useCM,
        useTG,
        hostZIndex,
    } = props;
    const { t } = useTranslation();

    // No day in the target = the whole list, not one linked day or item.
    const wholeList = target.localDate === undefined;

    const targetGroup = useMemo(() => {
        if (wholeList) return undefined;
        if (target.itemId != null) {
            const byItem = useTG.groups.find((g) =>
                g.items.some((i) => i.itemId === target.itemId)
            );
            if (byItem) return byItem;
        }
        return useTG.groups.find((g) => g.localDate === target.localDate);
    }, [useTG.groups, target.itemId, target.localDate, wholeList]);
    const targetItem =
        target.itemId != null
            ? targetGroup?.items.find((i) => i.itemId === target.itemId)
            : undefined;

    // Resolution: the loaded list (recent and still-open days, MIP-2842, or a possibly
    // stale IDB fast-path) may not contain the linked day. When the target is missing and
    // the hook isn't mid-load, load back to that day, then fetch exactly that day and
    // merge it in; a to-do that has moved to another day is looked for in everything.
    // Still missing = the link points at something this user can't see (deleted, or
    // another user's todo — the endpoint is owner-scoped) → notFound.
    const resolved = wholeList
        ? true
        : target.itemId != null
          ? targetItem !== undefined
          : targetGroup !== undefined;
    const targetKey = `${target.localDate}:${target.itemId}`;
    const [lookedUp, setLookedUp] = useState<string | null>(null);
    const notFound = !resolved && lookedUp === targetKey;
    // One lookup per target; a ref, so a re-render in the middle does not cancel it.
    const lookingUpRef = useRef<string | null>(null);

    // Refresh once per target so a stale IDB-cached completion state
    // doesn't pick the wrong tab below.
    useEffect(() => {
        void useTG.refresh();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target.localDate, target.itemId]);

    useEffect(() => {
        // Unreachable for the whole list (`resolved` is always true there);
        // narrows `localDate` for the fetch below.
        const localDate = target.localDate;
        if (resolved) {
            // A later re-read may drop the day again: then it is looked up again.
            lookingUpRef.current = null;
            setLookedUp(null);
            return;
        }
        if (useTG.isLoading || localDate === undefined) return;
        if (lookingUpRef.current === targetKey) return;
        lookingUpRef.current = targetKey;
        const stale = () => lookingUpRef.current !== targetKey;
        (async () => {
            // Into the list itself, so later re-reads keep it.
            await useTG.ensureLoadedFrom(localDate);
            if (stale()) return;
            // A day older than the list looks back is still looked up on its own.
            const fetched = await loadTodoGroups(myself, accessToken, localDate, localDate);
            if (stale()) return;
            const group = fetched?.find((g) => g.localDate === localDate);
            if (group) {
                useTG.setGroups((prev) => {
                    const rest = prev.filter((g) => g.groupId !== group.groupId);
                    return [...rest, group].sort((a, b) => b.localDate.localeCompare(a.localDate));
                });
            }
            const found =
                group !== undefined &&
                (target.itemId == null || group.items.some((i) => i.itemId === target.itemId));
            if (!found && target.itemId != null) await useTG.ensureAll();
            if (!stale()) setLookedUp(targetKey);
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resolved, useTG.isLoading, targetKey]);

    // Modal-local All/Incomplete tab. null = not decided yet (don't
    // render the pane until then, so the wrong tab never flashes).
    // Incomplete target → Incomplete tab; completed → All (the
    // Incomplete tab hides it); date-only link → All.
    // The whole list has no target item to decide it from, so it opens on the
    // tab the user last chose on the page (and only reads it: a chip pressed
    // in the modal changes the modal, never the page).
    const [showIncomplete, setShowIncomplete] = useState<boolean | null>(() =>
        wholeList ? (useCM.showOnlyInCompleteTodos ?? false) : null
    );
    useEffect(() => {
        if (showIncomplete !== null) return;
        if (target.itemId != null) {
            if (targetItem) setShowIncomplete(!targetItem.isCompleted);
        } else if (targetGroup) {
            setShowIncomplete(false);
        }
    }, [showIncomplete, target.itemId, targetItem, targetGroup]);

    const useCMOverride: ChatManagementState = useMemo(
        () => ({
            ...useCM,
            showOnlyInCompleteTodos: showIncomplete ?? false,
            setShowOnlyInCompleteTodos: setShowIncomplete,
            isSubChatVisible: false,
        }),
        [useCM, showIncomplete]
    );

    if (notFound) {
        return (
            <Box
                sx={{
                    alignItems: "center",
                    display: "flex",
                    height: "100%",
                    justifyContent: "center",
                    p: 4,
                    width: "100%",
                }}
            >
                <Typography level="body-md" sx={{ color: "neutral.500" }}>
                    {t.common.modalView.todoUnavailable}
                </Typography>
            </Box>
        );
    }

    if (!resolved || showIncomplete === null) {
        return (
            <Box
                sx={{
                    alignItems: "center",
                    display: "flex",
                    height: "100%",
                    justifyContent: "center",
                    p: 4,
                    width: "100%",
                }}
            >
                <Typography level="body-md" sx={{ color: "neutral.500" }}>
                    {t.common.modalView.loadingTodos}
                </Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ height: "100%", overflow: "hidden", width: "100%" }}>
            <ToDoPane
                hostZIndex={hostZIndex}
                myself={myself}
                setMyself={setMyself}
                socket={socket}
                useCM={useCMOverride}
                useTEM={useTEM}
                useTG={useTG}
                useUISM={useUISM}
                focusTarget={
                    target.localDate === undefined
                        ? undefined
                        : { itemId: target.itemId, localDate: target.localDate }
                }
                hostedInModal
            />
        </Box>
    );
};
