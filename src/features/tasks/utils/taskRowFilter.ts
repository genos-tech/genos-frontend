import type { ProjectStatusDef } from "../../../types/tasks";
import { FilterProps } from "../types/TaskTableTypes";
import { isExpiredDue } from "./dueWindow";
import { statusMatcher } from "./statusFilter";

/**
 * The per-row half of the task filter: status, expired, tags, priority, effort, sprint, milestone
 * and member, as predicates over a few plain facts about one task.
 *
 * It was inline in `TaskFilterMenu.applyFilters`, in the middle of the table's own rules (the
 * outdated-milestone cut, the sidebar milestone scope, root-only rows, the milestone rescue). It
 * is here, with no change in behaviour, so that the project chat's card filter (MIP-3053) can
 * filter by the same rules instead of a copy that would drift. The table keeps its loop, its
 * order and every rule that is about the TABLE: it asks this module only "does this row pass
 * this dimension?", and computes the facts it asks about (the table reads a milestone's many
 * assignees from the milestone list, and lets a closed milestone list its tasks when it was
 * opened on purpose, so the facts are the caller's to compute).
 *
 * A dimension set to "All" narrows nothing. Two edges are kept as they were, on purpose:
 * an EMPTY priority or effort selection matches nothing (it is not "All"), and tags match by
 * substring on the `/tag1/tag2/` string the server keeps in `concatTags`.
 */

// Sentinels used by the milestone filter alongside numeric milestone ids, so unattached tasks
// (`milestoneId == null`) can be filtered for or against explicitly.
export type MilestoneFilterKey = "all" | "none" | number;
export const MILESTONE_ALL: MilestoneFilterKey = "all";
export const MILESTONE_NONE: MilestoneFilterKey = "none";

// The same `all` / `none` / numeric-id shape, one level up the hierarchy (a sprint contains
// milestones). `none` means "not assigned to any sprint", a real and common state, not an error.
export type SprintFilterKey = "all" | "none" | number;
export const SPRINT_ALL: SprintFilterKey = "all";
export const SPRINT_NONE: SprintFilterKey = "none";

/** A user id, or one of the sentinels below: distinct `__…__` strings, so they can never
 *  collide with a real user id. */
export type MemberFilterKey = string;
export const MEMBER_ALL = "__all__";
export const MEMBER_NONE = "__none__";

export type RowFilterSelection = {
    status: readonly FilterProps[];
    tags: readonly FilterProps[];
    priorities: readonly FilterProps[];
    effortLevels: readonly FilterProps[];
    sprintKeys: readonly SprintFilterKey[];
    milestoneKeys: readonly MilestoneFilterKey[];
    memberKeys: readonly MemberFilterKey[];
};

/** What the matcher reads of one task. Every field is the caller's to compute. */
export type RowFacts = {
    /** The status the row reads as (the closed-ancestor rule applied, or not, by the caller). */
    effectiveStatus: string;
    customStatusId?: number | null;
    dueDate?: string | null;
    /** `/tag1/tag2/`, as the server keeps it. */
    concatTags?: string | null;
    priority?: string | null;
    effortLevel?: string | null;
    sprintId?: number | null;
    milestoneId?: number | null;
    /** Everyone the row counts as assigned to (a milestone may have several). */
    assigneeIds: readonly string[];
};

export type RowFilter = {
    /** A milestone selection other than "All" is in force. */
    milestoneFilterActive: boolean;
    /** A member selection other than "All" is in force. */
    memberFilterActive: boolean;
    /** The milestones picked by id (the "none" sentinel is not in it). */
    milestoneIdSet: ReadonlySet<number>;
    /** The status axis: true when no status narrows, else the effective status is picked. */
    status: (effectiveStatus: string, customStatusId: number | null | undefined) => boolean;
    /** The "Expired" axis: true unless Expired is picked and the due day is not before today. */
    expired: (dueDate: string | null | undefined) => boolean;
    tags: (concatTags: string | null | undefined) => boolean;
    priority: (priority: string | null | undefined) => boolean;
    effort: (effortLevel: string | null | undefined) => boolean;
    sprint: (sprintId: number | null | undefined) => boolean;
    milestone: (milestoneId: number | null | undefined) => boolean;
    member: (assigneeIds: readonly string[]) => boolean;
    /** Every dimension at once, for a caller with no rules of its own to weave between them. */
    all: (row: RowFacts) => boolean;
};

const onlyAll = (filters: readonly FilterProps[]): boolean =>
    filters.length === 1 && filters[0].label === "All";

/**
 * @param statusRows the project's own statuses (`useProjectStatuses`); a pick of one of them
 *   narrows nothing until they are loaded (`statusMatcher`).
 * @param todayStart local midnight today, in ms: what "expired" is measured against.
 */
export const buildRowFilter = (
    selection: RowFilterSelection,
    statusRows: readonly ProjectStatusDef[],
    todayStart: number
): RowFilter => {
    // --- Status: the status string (categories and the project's own statuses, a union) ---
    const matchesStatus = statusMatcher(selection.status, statusRows);
    const requireExpired = selection.status.some((s) => s.label === "Expired");

    // --- Tags ---
    const tagLabels =
        selection.tags.length > 0 && !onlyAll(selection.tags)
            ? selection.tags.map((t) => t.label)
            : null;

    // --- Priority / effort: "All" alone narrows nothing; an empty selection matches nothing ---
    const prioritySet = onlyAll(selection.priorities)
        ? null
        : new Set(selection.priorities.map((p) => p.label));
    const effortSet = onlyAll(selection.effortLevels)
        ? null
        : new Set(selection.effortLevels.map((e) => e.label));

    // --- Sprint ---
    // Reads `sprintId`, which the server maintains as a roll-up of the task's milestone, so
    // "No sprint" is the same set as "no milestone": the unscheduled backlog, usually the
    // biggest bucket in the project.
    const sprintFilterActive = !(
        selection.sprintKeys.length === 1 && selection.sprintKeys[0] === SPRINT_ALL
    );
    const sprintAllowNone = selection.sprintKeys.includes(SPRINT_NONE);
    const sprintIdSet = new Set<number>(
        selection.sprintKeys.filter((k): k is number => typeof k === "number")
    );

    // --- Milestone ---
    const milestoneFilterActive = !(
        selection.milestoneKeys.length === 1 && selection.milestoneKeys[0] === MILESTONE_ALL
    );
    const milestoneAllowNone = selection.milestoneKeys.includes(MILESTONE_NONE);
    const milestoneIdSet = new Set<number>(
        selection.milestoneKeys.filter((k): k is number => typeof k === "number")
    );

    // --- Member ---
    // A task matches a member if one of its assignees is in the selection (or it has none and
    // the "No assignee" sentinel is chosen).
    const memberFilterActive = !(
        selection.memberKeys.length === 1 && selection.memberKeys[0] === MEMBER_ALL
    );
    const memberAllowNone = selection.memberKeys.includes(MEMBER_NONE);
    const memberIdSet = new Set<string>(
        selection.memberKeys.filter((k) => k !== MEMBER_ALL && k !== MEMBER_NONE)
    );

    const status: RowFilter["status"] = (effectiveStatus, customStatusId) =>
        matchesStatus === null || matchesStatus(effectiveStatus, customStatusId);

    const expired: RowFilter["expired"] = (dueDate) => {
        if (!requireExpired) return true;
        if (!dueDate) return false;
        // A calendar day: due today is not expired (MIP-1816).
        return isExpiredDue(dueDate, todayStart);
    };

    const tags: RowFilter["tags"] = (concatTags) => {
        if (tagLabels === null) return true;
        if (!concatTags) return false;
        return tagLabels.some((label) => concatTags.includes(label));
    };

    const priority: RowFilter["priority"] = (value) =>
        prioritySet === null || prioritySet.has(value ?? "");

    const effort: RowFilter["effort"] = (value) =>
        effortSet === null || effortSet.has(value ?? "");

    const sprint: RowFilter["sprint"] = (sprintId) => {
        if (!sprintFilterActive) return true;
        return sprintId == null ? sprintAllowNone : sprintIdSet.has(sprintId);
    };

    const milestone: RowFilter["milestone"] = (milestoneId) => {
        if (!milestoneFilterActive) return true;
        return milestoneId == null ? milestoneAllowNone : milestoneIdSet.has(milestoneId);
    };

    const member: RowFilter["member"] = (assigneeIds) => {
        if (!memberFilterActive) return true;
        if (assigneeIds.length === 0) return memberAllowNone;
        return assigneeIds.some((id) => memberIdSet.has(id));
    };

    return {
        milestoneFilterActive,
        memberFilterActive,
        milestoneIdSet,
        status,
        expired,
        tags,
        priority,
        effort,
        sprint,
        milestone,
        member,
        all: (row) =>
            status(row.effectiveStatus, row.customStatusId) &&
            expired(row.dueDate) &&
            tags(row.concatTags) &&
            priority(row.priority) &&
            effort(row.effortLevel) &&
            sprint(row.sprintId) &&
            milestone(row.milestoneId) &&
            member(row.assigneeIds),
    };
};
