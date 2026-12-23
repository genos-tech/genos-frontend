import { compareText } from "../../../../i18n/collate";
import { parseCalendarDate } from "../../../../utils/calendarDate";
import { isFinishedStatus, STATUS_NAMES, WORKFLOW_STATUS_NAMES } from "../../meta/taskStatuses";
import { statusSolid } from "../../meta/taskTone";
import { Milestone, Sprint } from "../types";

/** Shared milestone sort logic: see `compareMilestones` for the rule (MIP-2001). */

// Custom display order for the milestone status chip. Anything not
// in this list is treated as "after Closed" so unknown / future
// statuses don't silently bubble to the top.
export const MILESTONE_STATUS_ORDER = WORKFLOW_STATUS_NAMES;
const MILESTONE_STATUS_LAST = MILESTONE_STATUS_ORDER.length;

/**
 * The statuses every project milestone load asks `GET /milestone/list/` for.
 * The API filters by them, so a status missing here never reaches the store:
 * "Blocked" was missing (MIP-1015), and the API sets it by itself when a
 * dependency blocks a milestone, so those milestones vanished from the
 * sidebar, filter, picker and dashboard. "Deleted" is left out on purpose:
 * with no `statuses` at all the API returns "Deleted"-status rows too.
 */
export const MILESTONE_LIST_STATUSES: readonly string[] = WORKFLOW_STATUS_NAMES;

// Shared palette for the milestone status chip. Mirrors the table's
// `statusOptions` swatch in `DraggableTaskTable.tsx` so the milestone
// status chip looks identical to the row's status chip across the
// sidebar (`MilestonesListItem`), the table filter dropdown
// (`TaskFilterMenu`) and any future surface that needs to render a
// milestone status badge. Anything outside this map falls back to the
// `Open` tone so an unknown / future status still renders sensibly.
// Derived from the one tone source (MIP-1122), so a milestone's Pending reads as
// a task's Pending. (Milestones auto-Block when a dependency blocks them.)
export const MILESTONE_STATUS_CHIP_COLORS: Record<string, { color: string; textColor: string }> =
    Object.fromEntries(STATUS_NAMES.map((name) => [name, statusSolid(name)]));

/** Resolve the chip palette for a milestone status, falling back to the `Open` tone. */
export const getMilestoneStatusChipColor = (
    status: string | null | undefined
): { color: string; textColor: string } =>
    (status && MILESTONE_STATUS_CHIP_COLORS[status]) || MILESTONE_STATUS_CHIP_COLORS.Open;

// Compare two due dates with `null` / `undefined` / empty-string sorted
// last. Returns the standard Array.sort sign (negative => a first).
export const compareDueDate = (
    a: string | null | undefined,
    b: string | null | undefined
): number => {
    const aHas = !!a;
    const bHas = !!b;
    if (aHas && !bHas) return -1;
    if (!aHas && bHas) return 1;
    if (!aHas && !bHas) return 0;
    return new Date(a as string).getTime() - new Date(b as string).getTime();
};

// Compare two milestone statuses against `MILESTONE_STATUS_ORDER`.
// Unknown values fall to the bottom of the list.
export const compareMilestoneStatus = (a: string, b: string): number => {
    const ia = MILESTONE_STATUS_ORDER.indexOf(a as (typeof MILESTONE_STATUS_ORDER)[number]);
    const ib = MILESTONE_STATUS_ORDER.indexOf(b as (typeof MILESTONE_STATUS_ORDER)[number]);
    return (ia === -1 ? MILESTONE_STATUS_LAST : ia) - (ib === -1 ? MILESTONE_STATUS_LAST : ib);
};

/** What the comparator needs beyond the milestone row itself. */
export type MilestoneSortContext = {
    /** Favorites first. Omitted = no favorite tier. */
    isFavorite?: (milestoneId: number) => boolean;
    /** Milestones in one of these sprints come before other open ones. */
    activeSprintIds?: ReadonlySet<number>;
};

const progressTime = (m: Milestone): number => {
    const t = m.lastProgressAt ? new Date(m.lastProgressAt).getTime() : NaN;
    return Number.isFinite(t) ? t : -Infinity;
};

/** Ids of the sprints that are running now (status "active"). */
export const getActiveSprintIds = (sprints: Sprint[]): Set<number> =>
    new Set(sprints.filter((s) => !s.isDeleted && s.status === "active").map((s) => s.sprintId));

/**
 * THE milestone order (MIP-2001), shared by the sidebar, the task preview's
 * Milestone dropdown, the table filter and the Task Stats Milestones tab:
 *   1. favorites first
 *   2. open work (Open / WIP / Blocked / Pending) before Closed
 *   3. milestones in the active sprint before other open ones
 *   4. most recent progress first (`lastProgressAt`: the milestone or any task
 *      under it, not the raw `tsUpdatedAt`); never-recorded sorts last
 *   5. nearest due date (none last), then title
 * Each tier only applies when the previous one tied.
 */
export const compareMilestones = (
    a: Milestone,
    b: Milestone,
    ctx: MilestoneSortContext = {}
): number => {
    if (ctx.isFavorite) {
        const fav = Number(ctx.isFavorite(b.milestoneId)) - Number(ctx.isFavorite(a.milestoneId));
        if (fav !== 0) return fav;
    }
    const closed = Number(isFinishedStatus(a.status)) - Number(isFinishedStatus(b.status));
    if (closed !== 0) return closed;
    if (ctx.activeSprintIds && !isFinishedStatus(a.status)) {
        const active =
            Number(b.sprintId != null && ctx.activeSprintIds.has(b.sprintId)) -
            Number(a.sprintId != null && ctx.activeSprintIds.has(a.sprintId));
        if (active !== 0) return active;
    }
    const ta = progressTime(a);
    const tb = progressTime(b);
    if (ta !== tb) return ta === -Infinity ? 1 : tb === -Infinity ? -1 : tb - ta;
    const dateCmp = compareDueDate(a.dueDate, b.dueDate);
    if (dateCmp !== 0) return dateCmp;
    return compareText(a.title, b.title);
};

/** Sort a copy of `milestones` by the shared order, resolving the active sprints from `sprints`. */
export const sortMilestones = (
    milestones: Milestone[],
    sprints: Sprint[],
    isFavorite?: (milestoneId: number) => boolean
): Milestone[] => {
    const ctx: MilestoneSortContext = { isFavorite, activeSprintIds: getActiveSprintIds(sprints) };
    return [...milestones].sort((a, b) => compareMilestones(a, b, ctx));
};

// Sprint statuses that count as "the sprint is over". Closed milestones
// tied to one of these sprints fall off the visible list so the sidebar
// (and any consumer using `selectVisibleMilestones`) doesn't accumulate
// finished items forever; "active" / "upcoming" sprints keep their
// milestones visible regardless of milestone status.
export const ENDED_SPRINT_STATUSES = new Set<Sprint["status"]>(["completed", "archived"]);

/**
 * Shared visibility selector for project milestones. The base set for every
 * surface that lists "currently relevant" milestones (sidebar, table filter,
 * picker, dashboard); the sidebar then moves Closed no-sprint milestones to
 * "Past milestones" (`selectSidebarLiveMilestones`):
 *   - Always hide soft-deleted milestones and the "Deleted" status.
 *   - Hide a Closed milestone only when its sprint is known AND
 *     already ended (completed/archived). Closed-without-sprint and
 *     Closed-while-sprint-data-still-loading both stay so we don't
 *     flicker rows out before sprint data arrives.
 *   - Anything else (Open / WIP / Blocked / Pending in any sprint or no sprint,
 *     plus Closed in active / upcoming sprints) stays.
 *
 * Output is sorted via `compareMilestones` so callers don't need to re-sort.
 */
/**
 * Sibling of `selectVisibleMilestones` for sprints. Returns the sprints
 * that count as "currently relevant" — anything not soft-deleted and
 * not already in an ended state (`completed` / `archived`). Order is
 * preserved from the input; callers that need a specific order should
 * sort themselves (the picker relies on the upstream order from
 * `useSM.projectSprints`).
 */
export const selectVisibleSprints = (sprints: Sprint[]): Sprint[] =>
    sprints.filter((s) => !s.isDeleted && !ENDED_SPRINT_STATUSES.has(s.status));

/**
 * The complement of `selectVisibleSprints`: the ended (completed /
 * archived) sprints, most-recently-ended FIRST.
 *
 * Used by the task filter's "Show past sprints" expander, which exists for
 * the same reason the milestone filter's does — auto-rolling sprints
 * accumulate indefinitely, so listing every one of them inline would bury
 * the two or three the user actually works in.
 *
 * Order is imposed here rather than inherited: `selectVisibleSprints`
 * deliberately preserves the upstream ascending order (the next sprint is
 * the interesting one), but for finished sprints the interesting one is the
 * one that just ended. Ties and unparseable dates fall back to
 * `sequenceNumber`, so a hand-created ad-hoc sprint with a bad date still
 * lands in a stable place instead of drifting between renders.
 */
export const selectEndedSprints = (sprints: Sprint[]): Sprint[] => {
    const endTime = (s: Sprint): number => {
        const t = s.endDate ? new Date(s.endDate).getTime() : NaN;
        return Number.isFinite(t) ? t : -Infinity;
    };
    return sprints
        .filter((s) => !s.isDeleted && ENDED_SPRINT_STATUSES.has(s.status))
        .sort((a, b) => endTime(b) - endTime(a) || b.sequenceNumber - a.sequenceNumber);
};

export const selectVisibleMilestones = (
    milestones: Milestone[],
    sprints: Sprint[],
    isFavorite?: (milestoneId: number) => boolean
): Milestone[] => {
    const endedSprintIds = new Set<number>(
        sprints
            .filter((s) => !s.isDeleted && ENDED_SPRINT_STATUSES.has(s.status))
            .map((s) => s.sprintId)
    );
    return sortMilestones(
        milestones.filter((m) => {
            if (m.isDeleted || m.status === "Deleted") return false;
            if (m.status === "Closed" && m.sprintId != null) {
                return !endedSprintIds.has(m.sprintId);
            }
            return true;
        }),
        sprints,
        isFavorite
    );
};

/**
 * "Outdated" (past-sprint) milestones — the ones we hide from the board /
 * table (and the member filter) and surface only through the sidebar's
 * "Past milestones" folder.
 *
 * Definition is deliberately NARROW: a milestone is outdated iff it's
 * **Closed AND tied to an ended (completed/archived) sprint**. This is a
 * subset of what `selectVisibleMilestones` hides — it intentionally does
 * NOT include `Deleted`/soft-deleted milestones, because this set gates
 * TASK hiding (`getOutdatedMilestoneIds`) and a stray deleted milestone
 * slipping in would make its tasks vanish with no way to reach them.
 * Deleted milestones/tasks are already handled by the status/column logic.
 *
 * Sorted via `compareMilestones` so the sidebar folder needs no re-sort.
 */
export const selectOutdatedMilestones = (
    milestones: Milestone[],
    sprints: Sprint[],
    isFavorite?: (milestoneId: number) => boolean
): Milestone[] => {
    const endedSprintIds = new Set<number>(
        sprints
            .filter((s) => !s.isDeleted && ENDED_SPRINT_STATUSES.has(s.status))
            .map((s) => s.sprintId)
    );
    return sortMilestones(
        milestones.filter(
            (m) =>
                !m.isDeleted &&
                m.status !== "Deleted" &&
                m.status === "Closed" &&
                m.sprintId != null &&
                endedSprintIds.has(m.sprintId)
        ),
        sprints,
        isFavorite
    );
};

/**
 * Rejected milestones are left out of the sidebar (MIP-3423). "Past milestones"
 * holds only Closed ones, so the live list is where this applies (Favorites has
 * its own filter). They stay in the store, so the filter, picker, table, board
 * and links still reach them, and one set back to another status (a starred one
 * stays starred) returns to the sidebar by itself.
 */
const isRejected = (m: Milestone): boolean => m.status === "Rejected";

/** A live (non-deleted) Closed milestone that was never given a sprint. */
const isClosedWithoutSprint = (m: Milestone): boolean =>
    !m.isDeleted && m.status === "Closed" && m.sprintId == null;

/**
 * SIDEBAR-ONLY milestone lists. The sidebar also files Closed milestones that
 * have no sprint under "Past milestones": they can never leave the live list
 * on their own (a milestone only ages out through an ended sprint), so they
 * would otherwise sit there forever.
 *
 * Deliberately NOT folded into `selectVisibleMilestones` /
 * `selectOutdatedMilestones`: those feed the picker, the filter and the
 * dashboard, and `getOutdatedMilestoneIds` hides TASKS. A Closed no-sprint
 * milestone's tasks must stay on the table and board, so only the sidebar
 * moves the row.
 */
export const selectSidebarLiveMilestones = (
    milestones: Milestone[],
    sprints: Sprint[],
    isFavorite?: (milestoneId: number) => boolean
): Milestone[] =>
    selectVisibleMilestones(milestones, sprints, isFavorite).filter(
        (m) => !isClosedWithoutSprint(m) && !isRejected(m)
    );

/** Sidebar "Past milestones": the outdated ones plus Closed milestones with no sprint. */
export const selectSidebarPastMilestones = (
    milestones: Milestone[],
    sprints: Sprint[],
    isFavorite?: (milestoneId: number) => boolean
): Milestone[] =>
    sortMilestones(
        [
            ...selectOutdatedMilestones(milestones, sprints),
            ...milestones.filter(isClosedWithoutSprint),
        ],
        sprints,
        isFavorite
    );

/** Ids of the outdated milestones (see `selectOutdatedMilestones`) — the
 *  hide-set the task filter uses to drop outdated milestones and their tasks. */
export const getOutdatedMilestoneIds = (milestones: Milestone[], sprints: Sprint[]): Set<number> =>
    new Set(selectOutdatedMilestones(milestones, sprints).map((m) => m.milestoneId));

/** A sprint bucket of milestones inside a year bucket. */
export type MilestoneSprintGroup = {
    sprintId: number | null;
    sprintName: string;
    milestones: Milestone[];
};

/** A year bucket of sprint buckets — "2026" → [sprint-X, sprint-Y] → … */
export type MilestoneYearGroup = { year: string; sprints: MilestoneSprintGroup[] };

/** Fallback bucket labels for milestones with no resolvable date / sprint. */
export const MILESTONE_YEAR_UNKNOWN = "—";
export const MILESTONE_SPRINT_UNKNOWN = "—";

/**
 * Group milestones into a two-level year → sprint tree so a long history
 * (e.g. 10 years × 100 milestones) doesn't render as one giant flat list —
 * used by both the sidebar's "Past milestones" folder and the filter's
 * expander, which render it as `<year>/<sprint>/<milestone>`.
 *
 * The year comes from the milestone's SPRINT end date (past milestones are
 * always tied to an ended sprint), falling back to the milestone's own due
 * date; undatable ones land in a trailing "—" year. Within a year, sprints
 * are ordered most-recently-ended first (a null / unknown sprint sorts last).
 * Milestones within a sprint keep their incoming (already
 * `compareMilestones`-sorted) order.
 */
export const groupMilestonesByYearAndSprint = (
    milestones: Milestone[],
    sprints: Sprint[]
): MilestoneYearGroup[] => {
    const sprintById = new Map<number, Sprint>(sprints.map((s) => [s.sprintId, s]));
    const yearOf = (m: Milestone): string => {
        const raw =
            (m.sprintId != null ? sprintById.get(m.sprintId)?.endDate : null) || m.dueDate || null;
        if (!raw) return MILESTONE_YEAR_UNKNOWN;
        // A calendar day: `new Date("2026-01-01")` is Dec 31 2025 west of UTC (MIP-1811).
        const y = (parseCalendarDate(raw) ?? new Date(raw)).getFullYear();
        return Number.isFinite(y) ? String(y) : MILESTONE_YEAR_UNKNOWN;
    };
    const sprintEndTime = (sprintId: number | null): number => {
        if (sprintId == null) return -Infinity; // undated sprint bucket sorts last
        const end = sprintById.get(sprintId)?.endDate;
        const time = end ? new Date(end).getTime() : NaN;
        return Number.isFinite(time) ? time : -Infinity;
    };

    // year -> (sprint key -> milestones), preserving incoming milestone order.
    const byYear = new Map<string, Map<string, Milestone[]>>();
    for (const m of milestones) {
        const year = yearOf(m);
        const sprintKey = m.sprintId != null ? String(m.sprintId) : "none";
        let sprintMap = byYear.get(year);
        if (!sprintMap) {
            sprintMap = new Map<string, Milestone[]>();
            byYear.set(year, sprintMap);
        }
        const arr = sprintMap.get(sprintKey);
        if (arr) arr.push(m);
        else sprintMap.set(sprintKey, [m]);
    }

    return [...byYear.entries()]
        .sort(([a], [b]) => {
            if (a === MILESTONE_YEAR_UNKNOWN) return 1;
            if (b === MILESTONE_YEAR_UNKNOWN) return -1;
            return Number(b) - Number(a);
        })
        .map(([year, sprintMap]) => ({
            year,
            sprints: [...sprintMap.entries()]
                .map(([key, ms]) => {
                    const sprintId = key === "none" ? null : Number(key);
                    const sprint = sprintId != null ? sprintById.get(sprintId) : undefined;
                    return {
                        sprintId,
                        sprintName: sprint?.name || MILESTONE_SPRINT_UNKNOWN,
                        milestones: ms,
                    };
                })
                .sort((s1, s2) => sprintEndTime(s2.sprintId) - sprintEndTime(s1.sprintId)),
        }));
};
