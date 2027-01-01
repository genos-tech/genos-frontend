import { ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Box } from "@mui/joy";
import { useLocation, useNavigate } from "react-router-dom";

import { PanelLoadFailed } from "../../../components/ui/feedback/ScreenLoadFailed";
import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { NoteManagementState } from "../../../hooks/notes/useNoteManagement";
import { UserProps } from "../../../types/admin";
import { lazyScreen } from "../../../utils/preloadableLazy";
import { notePathForOpenNote, parseNoteRoute } from "../common/hooks/useNoteRouting";
import { isDecisionsPath } from "./decisionsApi";
import { useDecisionsSummary } from "./decisionsStore";

const DecisionsView = lazyScreen(
    () => import("./DecisionsView").then((m) => ({ default: m.DecisionsView })),
    PanelLoadFailed
);

export type DecisionsPage = {
    /** The list is what the main pane shows. */
    open: boolean;
    /** The address names a note: leaving the list was for that note. */
    noteInUrl: boolean;
    /** The list itself, kept (hidden) once visited so its filters and place stay. */
    view: ReactNode;
};

/** MIP-4235: `/workspace/notes/decisions`, the list in the Notes page's main pane. */
export const useDecisionsPage = ({
    myself,
    useNM,
    isActiveRoute,
    onBack,
}: {
    myself: UserProps;
    useNM: NoteManagementState;
    isActiveRoute: boolean;
    /** A phone: the list has its own way back. */
    onBack: boolean;
}): DecisionsPage => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { state, version } = useDecisionsSummary(myself);
    const open = isActiveRoute && isDecisionsPath(pathname) && state !== "absent";
    const [seen, setSeen] = useState(open);
    if (open && !seen) setSeen(true);

    // A note opened while the list is up (a row of the sidebar, its search, "New note") takes
    // the list's place. `openTick` also moves for the note that is open already.
    const { openTick, activeTab } = useNM.tabsApi;
    const tickRef = useRef(openTick);
    const shownId =
        activeTab?.kind === "my"
            ? useNM.currentMyNote?.noteId
            : activeTab?.kind === "task"
              ? useNM.currentTaskNote?.noteId
              : useNM.currentChatNote?.noteId;
    useEffect(() => {
        if (!open) {
            tickRef.current = openTick;
            return;
        }
        // The note's own fields follow the tab a render later: wait for them.
        if (openTick === tickRef.current || !activeTab || shownId !== activeTab.noteId) return;
        tickRef.current = openTick;
        const path = notePathForOpenNote(useNM);
        if (path) navigate(path);
    }, [open, openTick, activeTab, shownId, useNM, navigate]);

    return {
        open,
        noteInUrl: parseNoteRoute(pathname).noteId !== undefined,
        view: seen ? (
            <Box
                sx={{
                    display: open ? "block" : "none",
                    height: "100%",
                    minHeight: 0,
                    width: "100%",
                }}
            >
                <Suspense fallback={<SkeletonRows count={4} twoLines />}>
                    <DecisionsView
                        key={myself.teamId}
                        active={open}
                        myself={myself}
                        version={version}
                        onBack={onBack ? () => navigate("/workspace/notes") : undefined}
                    />
                </Suspense>
            </Box>
        ) : null,
    };
};
