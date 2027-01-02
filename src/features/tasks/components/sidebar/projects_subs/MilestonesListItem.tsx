import { memo, ReactNode, useContext, useEffect, useMemo, useState } from "react";
import AddIcon from "@mui/icons-material/Add";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import DirectionsRunRoundedIcon from "@mui/icons-material/DirectionsRunRounded";
import FlagRoundedIcon from "@mui/icons-material/FlagRounded";
import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import {
    AvatarGroup,
    Box,
    Chip,
    List,
    ListItem,
    ListItemContent,
    Stack,
    Typography,
} from "@mui/joy";

import { AvatarWithStatus } from "../../../../../components/ui/avatars/avatarWithStatus";
import { BaseAvatar } from "../../../../../components/ui/avatars/BaseAvatar";
import { NavItem } from "../../../../../components/ui/nav/NavItem";
import {
    NAV_HOVER_MEDIA,
    NAV_OVERLAY_BG,
    NAV_OVERLAY_FADE,
} from "../../../../../components/ui/nav/navStyles";
import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g } from "../../../../../theme/tokens";
import { UserProps } from "../../../../../types/admin";
import { Milestone, MilestoneFolder } from "../../../sprint-milestone/types";
import { groupMilestonesByFolder } from "../../../sprint-milestone/utils/groupMilestonesByFolder";
import {
    getMilestoneStatusChipColor,
    groupMilestonesByYearAndSprint,
    selectSidebarLiveMilestones,
    selectSidebarPastMilestones,
} from "../../../sprint-milestone/utils/sortMilestones";
import { useFilteredMilestoneIds } from "../../../state/milestoneFilterStore";
import { ProjectStatusName } from "../../statuses/ProjectStatusName";
import { openMilestoneFromSidebar } from "../openMilestone";
import { TogglerWantedContext } from "../togglerWanted";
import { useSidebarOpen } from "../useSidebarOpen";
import type {
    SidebarTreePM,
    SidebarTreeSM,
    SidebarTreeTEM,
    SidebarTreeTM,
} from "../useSidebarSlices";
import { FavoriteMark, FolderMenu, MilestoneRowActions } from "./MilestoneFolderMenus";
import { ROW_ACTIONS_ENGAGED_ATTR } from "./milestoneRowEngaged";
import { MilestoneFolderModalState, ModalMilestoneFolder } from "./ModalMilestoneFolder";

const media_url = import.meta.env.VITE_MEDIA_ROOT_DJANGO;

// ── Narrow-sidebar layout (MIP-1012) ──
// The task sidebar is a resizable panel (10-30% of the window, ~137px at
// 1440). Rows adapt with CSS container queries only: no width state and no
// ResizeObserver, so dragging the panel never re-renders the tree (MIP-904).
//   - Every row is always 2 lines: row 2 never wraps; the sprint chip
//     ellipsizes while the status chip, avatars and progress chip keep size.
//   - `ms-list` (the root <List>) drives the indent: the staircase has to
//     shrink for folders, rows and the add rows together, so the container
//     is the element above all of them. A container can't query itself, so
//     the rule restyles the List's children.
//   - `ms-row` (each row's ListItemContent) drives the chips: what fits
//     depends on the row's OWN width, which differs by depth (a Past row is
//     indented three levels deeper than an unfiled one).
// The sidebar Sheet itself gets no containment: it hosts fixed-position UI
// (the search popper). Row menus portal to <body>, so they are unaffected.
const MS_LIST = "ms-list";
const MS_ROW = "ms-row";
// Where the row menu sits vertically: centred on the first line (title), so it
// covers the progress chip and not the second line's chips and avatars.
const MS_MENU_TOP = "17px";
// List width below which the indent steps get smaller.
const LIST_COMPACT_MAX_PX = 299;
// MIP-1021: below this list width (a panel of ~210px, the 10% minimum on most
// screens) the indent, Joy's nested inset and the ListItem padding shrink
// further: at ~140px the old 24px base + 32px inset + 8px padding left the
// title no room at all.
const LIST_TIGHT_MAX_PX = 199;
// ...and below this, folder rows drop their count chip (the title would get
// ~20px next to icon + count + arrow).
const LIST_NO_FOLDER_COUNT_MAX_PX = 159;
const PROGRESS_CLASS = "MsRowProgress";
const FAVORITE_MARK_CLASS = "MsRowFavoriteMark";
const ACTIONS_SPACER_CLASS = "MsRowActionsSpacer";
const FOLDER_COUNT_CLASS = "MsFolderCount";
// The title never gets less than this; a chip or the indent never wins.
const TITLE_MIN_WIDTH = "4ch";
// Row content widths (tuned in a browser): row 2 is the sprint chip (the
// flexible part), a status chip of up to ~60px and the avatars (~54px for
// four, ~34px for one + "+N"). Below 180px only one avatar + "+N" shows; below
// 160px the sprint chip would be an unreadable stub, so it goes; below 100px
// even status + one avatar can't fit, so the avatars go and status stays. The
// progress chip goes at the same width (MIP-1021): with it the title would
// get under ~60px (about 8 characters), and the title never goes.
const ROW_ONE_AVATAR_MAX_PX = 179;
const ROW_NO_SPRINT_MAX_PX = 159;
const ROW_NO_AVATARS_MAX_PX = 99;
const AVATARS_CLASS = "MsRowAvatars";
const SURPLUS_CLASS = "MsRowAvatarSurplus";
const SPRINT_CLASS = "MsRowSprint";

// ── Row menu and title room (MIP-1021, on NavItem since MIP-1163) ──
// A row's "..." menu shows only while the row is hovered, keyboard-focused or
// its menu is open, and always on a touch device (no hover there). While
// hidden it takes NO width and the row no longer keeps a margin for it, so the
// title gets that room and does not move when the menu appears: it overlays the
// row's right end. That is `NavItem`'s `actionsOverlay` mode, which owns the
// mechanics (the button stays in the tab order, opacity and pointer-events sit
// on the BUTTON, no `:has()` (MIP-963), the keyboard ring reads Joy's
// `.Mui-focusVisible`, an opaque hover-coloured background and a fade to the
// left). What this file decides is where the menu sits and how much room it keeps:
//   - `--nav-actions-reserve` is the room a touch device keeps free for the
//     visible buttons so they never cover the chips (32px per button). It is 0
//     for a mouse, and 0 in a compact (<= 299px) list on touch too: title room is
//     scarcer than chip room there, and the buttons simply overlay (with their
//     background, which the compact rule below puts back).
//   - The menu is centred on the first line (title). On a milestone row it replaces the
//     progress chip there (see "A milestone row's hover actions" below).
const MENU_BUTTON_TOUCH = "32px";
// How far the buttons sit from the row's end, and the end padding the rows keep
// (the tight tier narrows the second through `--nav-pad-end`).
const MENU_END = "4px";
const ROW_PAD_END = "12px";
// A folder row ends in a chevron that is also a click target: the menu sits
// just left of it (over the count chip), not on it. 18px = the chevron (16px) + its
// margin (4px) less 2px; plus the row's end padding;
// on touch the reserved 32px already keeps the chevron clear, so the menu goes
// back to the edge.
const FOLDER_MENU_END =
    "max(0px, calc(var(--nav-pad-end, 8px) + 18px - var(--nav-actions-reserve, 0px)))";
// A milestone row ends in two buttons (the star and the menu), so on touch it keeps
// twice the room a folder row (one button) does.
const MILESTONE_ACTIONS_OVERLAY = {
    top: MS_MENU_TOP,
    end: MENU_END,
    reserve: `calc(${MENU_BUTTON_TOUCH} * 2)`,
};
const FOLDER_ACTIONS_OVERLAY = { end: FOLDER_MENU_END, reserve: MENU_BUTTON_TOUCH };
// A compact list (<= 299px) reserves no room for the buttons even on touch, so they
// overlay again, with their background. Set on each row: a row's rule comes after
// the touch rule `NavItem` writes for itself.
const compactActionsSx = {
    [`@container ${MS_LIST} (max-width: ${LIST_COMPACT_MAX_PX}px)`]: {
        "--nav-actions-reserve": "0px",
        "--nav-actions-bg": NAV_OVERLAY_BG,
        "--nav-actions-fade": NAV_OVERLAY_FADE,
    },
} as const;

// ── A milestone row's hover actions (MIP-1156) ──
// Like the chat row, where the time gives way to Pin and "..." (MIP-1167): at rest the
// row is as it always was. While it is hovered, keyboard-focused or has its menu open,
// the progress counter and a favorite's small star LEAVE the row's first line, and the
// star (only if the milestone is not a favorite yet) and the "..." menu take their place.
// A same-width spacer holds the title's room, so the row never changes size and the
// buttons overlay nothing: they have no background to hide a title behind, and no fade.
//   - hover and the row button's keyboard ring are plain CSS on the row;
//   - keyboard focus on the star / menu button and an open menu come after the row button
//     in the DOM, which CSS cannot look back from (and `:has()` is out, MIP-963), so
//     `MilestoneRowActions` sets `ROW_ACTIONS_ENGAGED_ATTR` on the row for them.
// On touch the buttons are always visible in the room the row reserves, so nothing gives way.
const STAR_BUTTON_PX = 28;
const actionsInstead = (when: string) => ({
    [`${when} .${PROGRESS_CLASS}`]: { display: "none" },
    [`${when} .${FAVORITE_MARK_CLASS}`]: { display: "none" },
    [`${when} .${ACTIONS_SPACER_CLASS}`]: { display: "block" },
});
const milestoneActionsSx = {
    // Touch in a compact list: the buttons overlay the chips (no room reserved), so they
    // keep the opaque background. (Hover-capable lists never overlay, see below.)
    "@media (hover: none)": { ...compactActionsSx },
    [NAV_HOVER_MEDIA]: {
        // Nothing is under the buttons: no plate, no fade.
        "--nav-actions-bg": "transparent",
        "--nav-actions-fade": "none",
        // A tight list (<= 199px) has no room to hold: the buttons overlay the row's end again,
        // as they did before, so they get their opaque plate back and the spacer goes.
        [`@container ${MS_LIST} (max-width: ${LIST_TIGHT_MAX_PX}px)`]: {
            "--nav-actions-bg": NAV_OVERLAY_BG,
            "--nav-actions-fade": NAV_OVERLAY_FADE,
            [`& .${ACTIONS_SPACER_CLASS}`]: { width: 0 },
        },
        ...actionsInstead("&:hover"),
        ...actionsInstead("& > .Mui-focusVisible"),
        ...actionsInstead(`&[${ROW_ACTIONS_ENGAGED_ATTR}]`),
        // Focus on one button or its open menu would show only that button (NavItem reveals
        // the focused one): show both, so the spacer's room is not half empty.
        [`&[${ROW_ACTIONS_ENGAGED_ATTR}] .NavItem-actions button`]: {
            opacity: 1,
            pointerEvents: "auto",
        },
    },
} as const;

// Left indent for tree level `depth` (0 = directly under the project row).
// Normal 40/56/72/88px (spacing 5 + 2 per level); compact 24/32/40/48px;
// tight (list <= 199px) 16/22/28/34px.
const indentSx = (depth: number) => ({
    ml: `calc(var(--ms-indent-base) + ${depth} * var(--ms-indent-step))`,
});
// Joy puts an 8px gap between a row's icon and label; the icons carry
// their own right margin, so the tight tier drops it (`--ms-btn-gap`).
const BTN_GAP = "var(--ms-btn-gap, 8px)";

// The managers arrive as slices (MIP-971): TypeScript forbids reading a member
// outside them, and `memo` skips the render of an `AppBody` pass that changed
// none of the values below. Every prop must therefore be referentially stable
// from the parent: slices from `useSidebarSlices`, `myself` and the id.
type Props = {
    currentProjectId: number;
    usePM: SidebarTreePM;
    useSM: SidebarTreeSM;
    useTM: SidebarTreeTM;
    useTEM: SidebarTreeTEM;
    myself: UserProps;
};

// Folders (MIP-847): load the project's folders when the sidebar shows it, and again whenever
// its milestones reload, so a folder renamed or filed into elsewhere shows up. Members change
// folders from other tabs and devices; there is no socket push for them, same as sprint moves.
// A closed project's list is mounted too, so this waits until it is opened or pointed at. It is
// its own component so that opening a project does not render the project's rows again.
function LoadProjectFolders({
    projectId,
    loadFoldersForProject,
    tsLastMilestonesLoaded,
}: {
    projectId: number;
    loadFoldersForProject: (projectId: number) => Promise<unknown>;
    tsLastMilestonesLoaded: unknown;
}) {
    const wanted = useContext(TogglerWantedContext);
    useEffect(() => {
        // Not before the milestones have loaded once (MIP-2718): `tsLastMilestonesLoaded` is one value
        // for every project, so the first run at mount and the run when the milestones land were two
        // full rounds of requests, one per project in the sidebar. The run that follows a load is the
        // one this comment above asks for.
        if (!wanted || tsLastMilestonesLoaded === undefined) return;
        void loadFoldersForProject(projectId);
    }, [wanted, loadFoldersForProject, projectId, tsLastMilestonesLoaded]);
    return null;
}

export const MilestonesListItem = memo(function MilestonesListItem({
    currentProjectId,
    usePM,
    useSM,
    useTM,
    useTEM,
    myself,
}: Props) {
    const { t } = useTranslation(withTasks);

    const projectSprints = useSM.projectSprints[currentProjectId];
    const sprints = useMemo(() => projectSprints ?? [], [projectSprints]);
    const filteredIds = useFilteredMilestoneIds(currentProjectId, useTM.tableMilestoneFilterId);

    const milestones: Milestone[] = useMemo(
        () =>
            selectSidebarLiveMilestones(
                useSM.projectMilestones[currentProjectId] ?? [],
                sprints,
                useSM.isMilestoneFavorited
            ),
        [useSM.projectMilestones, currentProjectId, sprints, useSM.isMilestoneFavorited]
    );

    // "Past milestones": Closed milestones whose sprint has ended, plus Closed
    // milestones that never got a sprint (shown here as "No Sprint"). The
    // ended-sprint ones are hidden from the board/table (and the member
    // filter); this folder is the only way to reach them. Clicking one scopes the table/board to it (same
    // `handleOpen` as a live milestone), which un-hides its full task history.
    const pastMilestones: Milestone[] = useMemo(
        () =>
            selectSidebarPastMilestones(
                useSM.projectMilestones[currentProjectId] ?? [],
                sprints,
                useSM.isMilestoneFavorited
            ),
        [useSM.projectMilestones, currentProjectId, sprints, useSM.isMilestoneFavorited]
    );

    // Same past milestones, bucketed into a year → sprint tree so the folder
    // renders as `<year>/<sprint>/<milestone>` instead of a flat list that
    // could run to hundreds of rows. Display-only — every consumer that filters
    // or scopes still reads the flat `pastMilestones` above.
    const pastMilestonesByYear = useMemo(
        () => groupMilestonesByYearAndSprint(pastMilestones, sprints),
        [pastMilestones, sprints]
    );

    const projectFolders = useSM.projectFolders[currentProjectId];
    const folders: MilestoneFolder[] = useMemo(() => projectFolders ?? [], [projectFolders]);
    // Plain grouping of the VISIBLE milestones. A Closed milestone whose sprint
    // ended is not in `milestones`, so it appears only under Past milestones
    // (and keeps its folder for if it comes back).
    const { folders: folderGroups, unfiled } = useMemo(
        () => groupMilestonesByFolder(milestones, folders),
        [milestones, folders]
    );
    const [folderModal, setFolderModal] = useState<MilestoneFolderModalState | null>(null);
    // A Closed milestone that never had a sprint buckets under a null sprint
    // (its name would otherwise render as the "—" placeholder).
    const pastSprintLabel = (g: { sprintId: number | null; sprintName: string }) =>
        g.sprintId == null ? t.tasks.sidebar.noSprint : g.sprintName;

    const handleOpen = (milestoneId: number) =>
        openMilestoneFromSidebar({ usePM, useTM }, milestoneId, currentProjectId);

    const handleAddMilestone = () => {
        useTM.setIsCreatingTask({
            flag: true,
            parentTaskId: null,
            rootTaskId: null,
            creationKind: "milestone",
            milestoneId: null,
        });
        useTM.setIsTaskTableVisible(false);
    };

    // `depth` indents the row one tree level per step: 1 inside a folder, 3
    // inside the Past-milestones year/sprint tree (0 = the flat, top level).
    const renderMilestoneRow = (m: Milestone, depth = 0, canFile = true) => {
        const sprintName =
            m.sprintId == null
                ? t.tasks.sidebar.noSprint
                : (sprints.find((s) => s.sprintId === m.sprintId)?.name ??
                  t.tasks.sidebar.sprintFallback);
        const favorited = useSM.isMilestoneFavorited(m.milestoneId);
        const toggleFavorite = () => void useSM.toggleMilestoneFavorite(m);
        const selected = filteredIds.has(m.milestoneId);
        // A mouse keeps no room for the star and the menu (they take the progress counter's
        // place on hover); a touch device, where they are always visible, keeps 32px each.
        const rowSx = { ...indentSx(depth), ...milestoneActionsSx };
        return (
            <NavItem
                key={m.milestoneId}
                actionsOverlay={MILESTONE_ACTIONS_OVERLAY}
                lines={2}
                selected={selected}
                sx={rowSx}
                actions={
                    // The star and the "..." menu share the actions slot. Past milestones
                    // keep their folder but are not filed from here: they sit in the
                    // year/sprint tree, not in a folder, so their menu holds only the
                    // favorite item.
                    <MilestoneRowActions
                        canMove={canFile}
                        currentFolderId={m.folderId ?? null}
                        folders={folders}
                        isFavorited={favorited}
                        milestoneTitle={m.title}
                        onToggleFavorite={toggleFavorite}
                        onMoveToFolder={(folderId) =>
                            void useSM.moveMilestoneToFolder(m.milestoneId, folderId)
                        }
                    />
                }
                onClick={() => handleOpen(m.milestoneId)}
            >
                <Box sx={{ display: "flex", alignItems: "center", gap: BTN_GAP, py: 0.5 }}>
                    <FlagRoundedIcon sx={{ fontSize: 14, color: g.warning.solid, mr: 0.75 }} />
                    <ListItemContent
                        sx={{
                            containerType: "inline-size",
                            containerName: MS_ROW,
                            [`@container ${MS_ROW} (max-width: ${ROW_ONE_AVATAR_MAX_PX}px)`]: {
                                // Every avatar but the first. Not `:nth-child`, which Emotion
                                // reports as unsafe for server rendering (MIP-1056).
                                [`& .${AVATARS_CLASS} > * ~ *:not(.${SURPLUS_CLASS})`]: {
                                    display: "none",
                                },
                                [`& .${SURPLUS_CLASS}`]: { display: "flex" },
                            },
                            [`@container ${MS_ROW} (max-width: ${ROW_NO_SPRINT_MAX_PX}px)`]: {
                                [`& .${SPRINT_CLASS}`]: { display: "none" },
                            },
                            // One block: two keys with the same prelude would
                            // overwrite each other.
                            [`@container ${MS_ROW} (max-width: ${ROW_NO_AVATARS_MAX_PX}px)`]: {
                                [`& .${AVATARS_CLASS}`]: { display: "none" },
                                [`& .${PROGRESS_CLASS}`]: { display: "none" },
                            },
                        }}
                    >
                        <Stack
                            alignItems="center"
                            direction="row"
                            spacing={0.5}
                            // Clips the progress chip, never the title (which has a
                            // minimum width): the chip is the part that can go.
                            sx={{ minWidth: 0, overflow: "hidden" }}
                        >
                            <Typography
                                className="g-written-line"
                                level="body-sm"
                                sx={{
                                    flex: 1,
                                    minWidth: TITLE_MIN_WIDTH,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    // The row's own colour: secondary, primary on hover, the accent
                                    // when selected (the same as every NavItem).
                                    color: "inherit",
                                    fontWeight: "inherit",
                                }}
                            >
                                {m.title}
                            </Typography>
                            {favorited && <FavoriteMark className={FAVORITE_MARK_CLASS} />}
                            <Chip
                                className={PROGRESS_CLASS}
                                size="sm"
                                sx={{ flexShrink: 0 }}
                                variant="soft"
                            >
                                {m.tasksClosed ?? 0}/{m.tasksTotal ?? 0}
                            </Chip>
                            {/* Holds the buttons' room while they replace the chip and the
                                small star (hover, focus, open menu): hidden at rest. Their
                                width less the row's end padding they reach into, plus the
                                4px gap to the title; a favorite has no star button. */}
                            <Box
                                className={ACTIONS_SPACER_CLASS}
                                sx={{
                                    display: "none",
                                    flexShrink: 0,
                                    width: `max(0px, calc(${favorited ? 1 : 2} * ${STAR_BUTTON_PX}px + 4px - var(--nav-pad-end, 8px)))`,
                                    height: 1,
                                }}
                                aria-hidden
                            />
                        </Stack>
                        {/* One line at any width (MIP-1012): wrapping put each
                            chip on its own line. `useFlexGap` so a chip the
                            container query hides leaves no gap behind. */}
                        <Stack
                            alignItems="center"
                            direction="row"
                            spacing={0.5}
                            sx={{ mt: 0.25, flexWrap: "nowrap", minWidth: 0, overflow: "hidden" }}
                            useFlexGap
                        >
                            <Chip
                                className={SPRINT_CLASS}
                                size="sm"
                                sx={{ minWidth: 0, flexShrink: 1 }}
                                title={sprintName}
                                variant="outlined"
                            >
                                {sprintName}
                            </Chip>
                            {(() => {
                                const tone = getMilestoneStatusChipColor(m.status);
                                return (
                                    <Chip
                                        size="sm"
                                        variant="solid"
                                        sx={{
                                            backgroundColor: tone.color,
                                            color: tone.textColor,
                                            fontWeight: 600,
                                            flexShrink: 0,
                                        }}
                                    >
                                        <ProjectStatusName
                                            customStatusId={m.customStatusId}
                                            projectId={m.projectId}
                                            status={m.status}
                                        />
                                    </Chip>
                                );
                            })()}
                            <Box sx={{ flex: 1 }} />
                            <AvatarGroup
                                className={AVATARS_CLASS}
                                size="sm"
                                sx={{ "--Avatar-size": "18px", flexShrink: 0 }}
                            >
                                {m.assignees.slice(0, 4).map((a) => {
                                    const userIdKey = a.userId != null ? String(a.userId) : "";
                                    const profile = userIdKey
                                        ? useTEM.teamMemberProfiles[userIdKey]
                                        : undefined;
                                    // Use AvatarWithStatus when we can resolve
                                    // the team member profile (gives us online
                                    // pulse + click-to-profile); fall back to a
                                    // plain Avatar for legacy assignees that
                                    // aren't in the team profile map (e.g.
                                    // recently removed members).
                                    return profile ? (
                                        <AvatarWithStatus
                                            key={userIdKey}
                                            avatarSize={18}
                                            avatarUser={profile}
                                            isYou={String(myself.userId) === userIdKey}
                                            myself={myself}
                                            showPulseDot={false}
                                        />
                                    ) : (
                                        <BaseAvatar
                                            key={userIdKey || `idx-${a.username}`}
                                            name={a.username}
                                            size={18}
                                            src={
                                                a.profileImageUrl
                                                    ? `${media_url}/${a.profileImageUrl}`
                                                    : undefined
                                            }
                                        />
                                    );
                                })}
                                {/* Narrow rows show the first avatar plus this
                                    count of everyone else (hidden otherwise). */}
                                {m.assignees.length > 1 && (
                                    <BaseAvatar
                                        className={SURPLUS_CLASS}
                                        size={18}
                                        sx={{ display: "none", fontSize: 10 }}
                                    >
                                        +{m.assignees.length - 1}
                                    </BaseAvatar>
                                )}
                            </AvatarGroup>
                        </Stack>
                    </ListItemContent>
                </Box>
            </NavItem>
        );
    };

    return (
        <>
            <LoadProjectFolders
                loadFoldersForProject={useSM.loadFoldersForProject}
                projectId={currentProjectId}
                tsLastMilestonesLoaded={useSM.tsLastMilestonesLoaded}
            />
            <List
                sx={(theme) => ({
                    gap: 0.25,
                    containerType: "inline-size",
                    containerName: MS_LIST,
                    "--ms-indent-base": theme.spacing(5),
                    "--ms-indent-step": theme.spacing(2),
                    "--nav-pad-end": ROW_PAD_END,
                    [`@container ${MS_LIST} (max-width: ${LIST_COMPACT_MAX_PX}px)`]: {
                        "& > *": {
                            "--ms-indent-base": theme.spacing(3),
                            "--ms-indent-step": theme.spacing(1),
                        },
                    },
                    [`@container ${MS_LIST} (max-width: ${LIST_TIGHT_MAX_PX}px)`]: {
                        "& > *": {
                            "--ms-indent-base": "16px",
                            "--ms-indent-step": "6px",
                            "--ms-btn-gap": "0px",
                            "--nav-pad-end": "4px",
                            "--nav-gap": "3px",
                        },
                    },
                    [`@container ${MS_LIST} (max-width: ${LIST_NO_FOLDER_COUNT_MAX_PX}px)`]: {
                        [`& .${FOLDER_COUNT_CLASS}`]: { display: "none" },
                    },
                })}
            >
                {folderGroups.map(({ folder, milestones: inFolder }) => (
                    <MilestoneTreeFolder
                        key={`folder-${folder.folderId}`}
                        count={inFolder.length}
                        depth={0}
                        icon={<FolderRoundedIcon sx={{ color: g.text.tertiary }} />}
                        label={folder.name}
                        storageKey={`project:${currentProjectId}:folder:${folder.folderId}`}
                        actions={
                            <FolderMenu
                                folderName={folder.name}
                                onDelete={() =>
                                    setFolderModal({
                                        mode: "delete",
                                        folderId: folder.folderId,
                                        name: folder.name,
                                    })
                                }
                                onRename={() =>
                                    setFolderModal({
                                        mode: "rename",
                                        folderId: folder.folderId,
                                        name: folder.name,
                                    })
                                }
                            />
                        }
                        defaultOpen
                    >
                        {inFolder.map((m) => renderMilestoneRow(m, 1))}
                    </MilestoneTreeFolder>
                ))}
                {folderGroups.length > 0 && unfiled.length > 0 && (
                    <ListItem sx={{ pl: 0, pb: 0, pr: 1 }}>
                        <Typography
                            level="body-xs"
                            sx={{
                                ...indentSx(0),
                                pl: 1,
                                opacity: 0.55,
                                textTransform: "uppercase",
                            }}
                        >
                            {t.tasks.folders.unfiled}
                        </Typography>
                    </ListItem>
                )}
                {unfiled.map((m) => renderMilestoneRow(m))}
                {pastMilestones.length > 0 && (
                    <MilestoneTreeFolder
                        count={pastMilestones.length}
                        depth={0}
                        icon={<HistoryRoundedIcon sx={{ color: g.text.tertiary }} />}
                        label={t.tasks.sidebar.pastMilestones}
                        storageKey={`project:${currentProjectId}:past`}
                    >
                        {pastMilestonesByYear.map((yearGroup) => {
                            const yearCount = yearGroup.sprints.reduce(
                                (n, s) => n + s.milestones.length,
                                0
                            );
                            return (
                                <MilestoneTreeFolder
                                    key={yearGroup.year}
                                    count={yearCount}
                                    depth={1}
                                    label={yearGroup.year}
                                    storageKey={`project:${currentProjectId}:past:${yearGroup.year}`}
                                    icon={
                                        <CalendarMonthRoundedIcon
                                            sx={{ color: g.text.tertiary }}
                                        />
                                    }
                                >
                                    {yearGroup.sprints.map((sprintGroup) => (
                                        <MilestoneTreeFolder
                                            key={sprintGroup.sprintId ?? "none"}
                                            count={sprintGroup.milestones.length}
                                            depth={2}
                                            label={pastSprintLabel(sprintGroup)}
                                            storageKey={`project:${currentProjectId}:past:${yearGroup.year}:${sprintGroup.sprintId ?? "none"}`}
                                            icon={
                                                <DirectionsRunRoundedIcon
                                                    sx={{ color: g.text.tertiary }}
                                                />
                                            }
                                        >
                                            {sprintGroup.milestones.map((m) =>
                                                renderMilestoneRow(m, 3, false)
                                            )}
                                        </MilestoneTreeFolder>
                                    ))}
                                </MilestoneTreeFolder>
                            );
                        })}
                    </MilestoneTreeFolder>
                )}
                <AddMilestoneRow onClick={handleAddMilestone} />
                <AddFolderRow onClick={() => setFolderModal({ mode: "create" })} />
                <ModalMilestoneFolder
                    state={folderModal}
                    onClose={() => setFolderModal(null)}
                    onDelete={(folderId) => useSM.removeFolder(folderId, currentProjectId)}
                    onCreate={async (name) =>
                        (await useSM.createFolder(currentProjectId, name)) !== null
                    }
                    onRename={async (folderId, name) =>
                        (await useSM.renameFolder(folderId, currentProjectId, name)) !== null
                    }
                />
            </List>
        </>
    );
});

// Generic collapsible folder used for every level of the "Past milestones"
// tree (Past milestones → year → sprint). Defaults collapsed — it's an
// archive, not something the user looks at every session. `depth` sets the
// indent (`indentSx`) so nested levels staircase inward.
const MilestoneTreeFolder = ({
    icon,
    label,
    count,
    depth,
    children,
    defaultOpen = false,
    actions,
    storageKey,
}: {
    icon: ReactNode;
    label: string;
    count: number;
    depth: number;
    children: ReactNode;
    // Folders of live milestones open by default (the work is the point);
    // the Past-milestones archive stays collapsed.
    defaultOpen?: boolean;
    // Row actions (a "..." menu), overlaid at the row's right end.
    actions?: ReactNode;
    // Remembers the folder's open / closed state on this device (MIP-1055).
    storageKey: string;
}) => {
    const [open, setOpen] = useSidebarOpen(storageKey, defaultOpen);
    return (
        <>
            <NavItem
                actions={actions}
                actionsOverlay={FOLDER_ACTIONS_OVERLAY}
                aria-expanded={open}
                icon={icon}
                label={label}
                // The title never gets less than this; the count or the indent never wins.
                labelSx={{ minWidth: TITLE_MIN_WIDTH, fontWeight: 500 }}
                sx={{ ...indentSx(depth), ...compactActionsSx }}
                // Count and arrow share one slot, so the row has one gap there, not two.
                trailing={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <Chip className={FOLDER_COUNT_CLASS} size="sm" variant="soft">
                            {count}
                        </Chip>
                        <KeyboardArrowDownRoundedIcon
                            sx={{
                                fontSize: 16,
                                color: g.text.tertiary,
                                transition: "transform 0.2s ease",
                                transform: open ? "rotate(180deg)" : "none",
                            }}
                        />
                    </Box>
                }
                onClick={() => setOpen((prev) => !prev)}
            />
            {open && children}
        </>
    );
};

const AddMilestoneRow = ({ onClick }: { onClick: () => void }) => {
    const { t } = useTranslation(withTasks);
    return (
        <NavItem
            icon={<AddIcon />}
            label={t.tasks.sidebar.addMilestone}
            sx={{ ...indentSx(0), color: g.text.tertiary }}
            onClick={onClick}
        />
    );
};

const AddFolderRow = ({ onClick }: { onClick: () => void }) => {
    const { t } = useTranslation(withTasks);
    return (
        <NavItem
            icon={<FolderRoundedIcon />}
            label={t.tasks.folders.newFolder}
            sx={{ ...indentSx(0), color: g.text.tertiary }}
            onClick={onClick}
        />
    );
};
