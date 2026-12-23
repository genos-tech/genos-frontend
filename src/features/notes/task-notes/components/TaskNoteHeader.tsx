import { ReactNode, useMemo } from "react";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import { Stack, Typography } from "@mui/joy";

import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { NoteManagementState } from "../../../../hooks/notes/useNoteManagement";
import { useTranslation } from "../../../../i18n";
import { buildTaskNoteContextCrumbs, TaskNoteCrumbKind } from "../../../../utils/note";
import { ContextCrumb, NoteBreadcrumbs } from "../../common/components/NoteBreadcrumbs";
import { requestSidebarReveal, useCanRevealInSidebar } from "../../common/utils/sidebarReveal";

// Per-level glyphs for the Project → Milestone → Task container chain.
const TASK_CRUMB_ICON: Record<TaskNoteCrumbKind, ReactNode> = {
    project: <AccountTreeRoundedIcon />,
    milestone: <FlagRoundedIcon />,
    task: <AssignmentRoundedIcon />,
};

interface TaskNoteHeaderProps {
    useNM: NoteManagementState;
}

export const TaskNoteHeader = ({ useNM }: TaskNoteHeaderProps) => {
    const { t } = useTranslation();
    const isMobile = useIsMobile();

    // Container ancestry of the open task note, prepended to the note
    // breadcrumb: Project → Milestone (if any) → parent Task (if a
    // subtask) → Task, mirroring the sidebar's nesting. All notes in a
    // task-note chain belong to the same task, so it derives off the
    // chain's root meta node.
    const canReveal = useCanRevealInSidebar();
    const contextCrumbs = useMemo<ContextCrumb[]>(() => {
        const root = useNM.currentTaskNoteChain?.[0];
        const crumbs = buildTaskNoteContextCrumbs(root);
        // The sidebar's folders are `project-<p>` then `project-<p>-task-<t>`, one per task level.
        // A crumb reveals the project plus every task folder down to it; a crumb with no folder
        // of its own (an old milestone) shows its nearest one above.
        const projectKey = root ? `project-${root.projectId}` : "";
        const folderKeys: string[] = [];
        return crumbs.map((c) => {
            if (c.folderTaskId != null && root) {
                folderKeys.push(`${projectKey}-task-${c.folderTaskId}`);
            }
            const groupKeys = root ? [projectKey, ...folderKeys] : [];
            return {
                key: c.key,
                label: c.label,
                icon: TASK_CRUMB_ICON[c.kind],
                onReveal:
                    canReveal && root
                        ? () => requestSidebarReveal({ space: 2, groupKeys })
                        : undefined,
            };
        });
    }, [useNM.currentTaskNoteChain, canReveal]);

    // Mobile: title only — shares the single header row with back +
    // actions (breadcrumbs are desktop chrome).
    if (isMobile) {
        const chain = useNM.currentTaskNoteChain ?? [];
        const title =
            useNM.currentTaskNote?.title ||
            chain[chain.length - 1]?.title ||
            t.notes.header.taskNotesLabel;
        return (
            <Typography level="title-sm" sx={{ flex: 1, minWidth: 0, fontWeight: 700 }} noWrap>
                {title}
            </Typography>
        );
    }

    return (
        <Stack alignItems="center" direction="row" spacing={1} sx={{ minWidth: 0, flex: 1 }}>
            <NoteBreadcrumbs
                color="success"
                contextCrumbs={contextCrumbs}
                icon={<AssignmentRoundedIcon />}
                label={t.notes.header.taskNotesLabel}
                noteChain={useNM.currentTaskNoteChain}
                onNodeClick={(noteId) => useNM.loadNote(2, noteId, -1)}
            />
            {/* Version history moved to the header's ⋮ (More) menu — see
                NoteHeaderActions. */}
        </Stack>
    );
};
