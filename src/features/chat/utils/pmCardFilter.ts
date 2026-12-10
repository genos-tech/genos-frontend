import { CardFacet, PM_ROLES, PmRole } from "../../../types/channel";
import type { ProjectStatusDef } from "../../../types/tasks";
import { ACTIVE_STATUS_NAMES } from "../../tasks/meta/taskStatuses";
import {
    FilterProps,
    predefinedEffortLevelFilters,
    predefinedPriorityFilters,
    predefinedStatusFilters,
} from "../../tasks/types/TaskTableTypes";
import { statusPick } from "../../tasks/utils/statusFilter";
import {
    buildRowFilter,
    MEMBER_ALL,
    MILESTONE_ALL,
    RowFacts,
    RowFilterSelection,
    SPRINT_ALL,
} from "../../tasks/utils/taskRowFilter";

/**
 * The project chat's card filter (MIP-3053): which of the task and milestone cards to show.
 *
 * Four presets cover the common cases (All tasks, My tasks, Open tasks, My open tasks). "Customize"
 * edits the same dimensions the task table filters on, matched by the same code
 * (`tasks/utils/taskRowFilter`), plus one only this chat has: which of the viewer's ROLES in a task
 * count as "mine". What is stored and edited here is identity (labels, ids), never predicates, as
 * in `taskFilterStorage`, so a definition that changes in a later release is picked up.
 *
 * The facts a card is judged on come from the server (`card-facets`): they belong to the task, not
 * the message, so they cannot ride on the messages the chat already holds.
 */

export { PM_ROLES };
export type { CardFacet, PmRole };

export type PmPreset = "all" | "mine" | "open" | "mineOpen";
export const PM_PRESETS: readonly PmPreset[] = ["all", "mine", "open", "mineOpen"];

/** The statuses "Open tasks" keeps: everything not finished. */
export const OPEN_STATUS_LABELS = ACTIVE_STATUS_NAMES;

/** What Customize edits. Empty means "no narrowing" for every list. */
export type PmCustomFilter = {
    involvement: "anyone" | "me";
    /** Which roles make a task mine, when `involvement` is "me". Never empty then. */
    roles: PmRole[];
    /** Status labels from `predefinedStatusFilters` (Open, WIP, ..., Expired). */
    status: string[];
    /** The project's own statuses picked by id. */
    statusIds: number[];
    priorities: string[];
    /** Tag names. */
    tags: string[];
    /** Sprint ids, or "none" for tasks in no sprint. */
    sprintKeys: ("none" | number)[];
    /** Milestone ids, or "none" for tasks in no milestone. */
    milestoneKeys: ("none" | number)[];
    /** User ids, or the table's `none` sentinel for unassigned. */
    memberKeys: string[];
};

export type PmFilterState =
    | { kind: "preset"; preset: PmPreset }
    | { kind: "custom"; filter: PmCustomFilter };

export const DEFAULT_PM_FILTER_STATE: PmFilterState = { kind: "preset", preset: "all" };

export const emptyCustomFilter = (): PmCustomFilter => ({
    involvement: "anyone",
    roles: [...PM_ROLES],
    status: [],
    statusIds: [],
    priorities: [],
    tags: [],
    sprintKeys: [],
    milestoneKeys: [],
    memberKeys: [],
});

/** The custom filter a preset stands for: what Customize opens with. */
export const presetFilter = (preset: PmPreset): PmCustomFilter => {
    const base = emptyCustomFilter();
    if (preset === "mine" || preset === "mineOpen") base.involvement = "me";
    if (preset === "open" || preset === "mineOpen") base.status = [...OPEN_STATUS_LABELS];
    return base;
};

const sameList = (a: readonly unknown[], b: readonly unknown[]): boolean =>
    a.length === b.length && a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));

export const sameCustomFilter = (a: PmCustomFilter, b: PmCustomFilter): boolean =>
    a.involvement === b.involvement &&
    // The roles only matter while the filter is about the viewer.
    (a.involvement === "anyone" || sameList(a.roles, b.roles)) &&
    sameList(a.status, b.status) &&
    sameList(a.statusIds, b.statusIds) &&
    sameList(a.priorities, b.priorities) &&
    sameList(a.tags, b.tags) &&
    sameList(a.sprintKeys, b.sprintKeys) &&
    sameList(a.milestoneKeys, b.milestoneKeys) &&
    sameList(a.memberKeys, b.memberKeys);

/** The state a filter stands for: a preset when it equals one, so the menu names it. */
export const stateOfFilter = (filter: PmCustomFilter): PmFilterState => {
    for (const preset of PM_PRESETS) {
        if (sameCustomFilter(filter, presetFilter(preset))) return { kind: "preset", preset };
    }
    return { kind: "custom", filter };
};

/** The custom filter a state stands for. */
export const filterOfState = (state: PmFilterState): PmCustomFilter =>
    state.kind === "preset" ? presetFilter(state.preset) : state.filter;

/** Whether the state hides anything at all: "All tasks" and an empty Customize do not. */
export const isNarrowing = (state: PmFilterState): boolean =>
    !sameCustomFilter(filterOfState(state), presetFilter("all"));

/** A stable key of a state, to tell when the view of the cards changed. */
export const stateKey = (state: PmFilterState): string =>
    state.kind === "preset" ? `p:${state.preset}` : `c:${JSON.stringify(state.filter)}`;

// ---------------------------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------------------------

const allStatus = predefinedStatusFilters[0];
const allPriority = predefinedPriorityFilters[0];

const tagFilter = (name: string): FilterProps => ({
    label: name,
    filterModel: { items: [] },
    lightModeColor: allStatus.lightModeColor,
    darkModeColor: allStatus.darkModeColor,
});

const byLabel = (pool: readonly FilterProps[], labels: readonly string[]): FilterProps[] =>
    labels.flatMap((label) => pool.filter((f) => f.label === label && f.label !== "All"));

/** The table's selection shape for a custom filter. An empty list is that dimension's "All". */
export const selectionOf = (filter: PmCustomFilter): RowFilterSelection => {
    const status = [
        ...byLabel(predefinedStatusFilters, filter.status),
        ...filter.statusIds.map(statusPick),
    ];
    const priorities = byLabel(predefinedPriorityFilters, filter.priorities);
    return {
        status: status.length ? status : [allStatus],
        tags: filter.tags.length ? filter.tags.map(tagFilter) : [tagFilter("All")],
        priorities: priorities.length ? priorities : [allPriority],
        // The table keeps its effort filter switched off, and so does this.
        effortLevels: [predefinedEffortLevelFilters[0]],
        sprintKeys: filter.sprintKeys.length ? filter.sprintKeys : [SPRINT_ALL],
        milestoneKeys: filter.milestoneKeys.length ? filter.milestoneKeys : [MILESTONE_ALL],
        memberKeys: filter.memberKeys.length ? filter.memberKeys : [MEMBER_ALL],
    };
};

/** `/tag1/tag2/`, the form the table's tag filter searches. */
export const concatTagsOf = (tags: readonly string[]): string | null =>
    tags.length > 0 ? `/${tags.join("/")}/` : null;

export const factsOfFacet = (facet: CardFacet): RowFacts => ({
    effectiveStatus: facet.effectiveStatus,
    customStatusId: facet.customStatusId,
    dueDate: facet.dueDate,
    concatTags: concatTagsOf(facet.tags),
    priority: facet.priority,
    effortLevel: facet.effortLevel,
    sprintId: facet.sprintId,
    milestoneId: facet.milestoneId,
    assigneeIds: facet.assigneeIds,
});

/** Whether the viewer is involved in a task by a role that counts. */
const isMine = (facet: CardFacet, roles: readonly PmRole[]): boolean =>
    facet.mine.some((role) => roles.includes(role));

export type CardMatcher = (taskId: number | null | undefined) => boolean;

/**
 * Who stays: a function from a card's task id to "show it".
 *
 * A card whose task the facts do not hold is SHOWN (a task made a moment ago, a card the server
 * could not read): the filter hides what it knows to be unwanted, never a card it cannot judge.
 * A message with no task (a notice a rule left) is shown only while nothing is filtered.
 */
export const buildCardMatcher = (
    state: PmFilterState,
    facets: ReadonlyMap<number, CardFacet>,
    statusRows: readonly ProjectStatusDef[],
    todayStart: number
): CardMatcher => {
    if (!isNarrowing(state)) return () => true;
    const filter = filterOfState(state);
    const rows = buildRowFilter(selectionOf(filter), statusRows, todayStart);
    const onlyMine = filter.involvement === "me";
    return (taskId) => {
        if (taskId == null) return false;
        const facet = facets.get(taskId);
        if (facet === undefined) return true;
        if (onlyMine && !isMine(facet, filter.roles)) return false;
        return rows.all(factsOfFacet(facet));
    };
};

/** `messages` that pass, in order. The same array when everything passes. */
export const filterCards = <T extends { taskId: number | null }>(
    messages: readonly T[],
    matches: CardMatcher
): readonly T[] => {
    const kept = messages.filter((m) => matches(m.taskId));
    return kept.length === messages.length ? messages : kept;
};

/**
 * Where the first-unread index of the FULL list lands in the filtered one: the first card at or
 * after it that is still shown, or null (land at the bottom) when none is. The cursor may sit on a
 * card the filter hides, so it is resolved against the full list first.
 */
export const firstUnreadInView = <T extends { messageIdWithChatId?: string }>(
    full: readonly T[],
    view: readonly T[],
    fullIndex: number | null
): number | null => {
    if (fullIndex == null) return null;
    if (view === full) return fullIndex;
    const position = new Map<string | undefined, number>();
    full.forEach((m, i) => position.set(m.messageIdWithChatId, i));
    for (let i = 0; i < view.length; i++) {
        const at = position.get(view[i].messageIdWithChatId);
        if (at !== undefined && at >= fullIndex) return i;
    }
    return null;
};

// ---------------------------------------------------------------------------------------------
// Remembering the choice (per project, on this device)
// ---------------------------------------------------------------------------------------------

const STORAGE_PREFIX = "genos:pmCardFilter:v1:";
const storageKey = (projectId: number | string) => `${STORAGE_PREFIX}${projectId}`;

const strings = (raw: unknown): string[] =>
    Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
const keys = (raw: unknown): ("none" | number)[] =>
    Array.isArray(raw)
        ? raw.filter((x): x is "none" | number => x === "none" || Number.isInteger(x))
        : [];
const ints = (raw: unknown): number[] =>
    Array.isArray(raw) ? raw.filter((x): x is number => Number.isInteger(x) && x > 0) : [];

/** A stored value, made safe: anything unreadable is "All tasks". Unknown parts are dropped. */
export const sanitizeState = (raw: unknown): PmFilterState => {
    if (!raw || typeof raw !== "object") return DEFAULT_PM_FILTER_STATE;
    const value = raw as Record<string, unknown>;
    if (value.kind === "preset") {
        return PM_PRESETS.includes(value.preset as PmPreset)
            ? { kind: "preset", preset: value.preset as PmPreset }
            : DEFAULT_PM_FILTER_STATE;
    }
    if (value.kind !== "custom" || !value.filter || typeof value.filter !== "object") {
        return DEFAULT_PM_FILTER_STATE;
    }
    const f = value.filter as Record<string, unknown>;
    const roles = strings(f.roles).filter((r): r is PmRole => PM_ROLES.includes(r as PmRole));
    const statusLabels = new Set(predefinedStatusFilters.map((s) => s.label));
    const priorityLabels = new Set(predefinedPriorityFilters.map((p) => p.label));
    const filter: PmCustomFilter = {
        involvement: f.involvement === "me" ? "me" : "anyone",
        roles: roles.length ? roles : [...PM_ROLES],
        status: strings(f.status).filter((s) => s !== "All" && statusLabels.has(s)),
        statusIds: ints(f.statusIds),
        priorities: strings(f.priorities).filter((p) => p !== "All" && priorityLabels.has(p)),
        tags: strings(f.tags),
        sprintKeys: keys(f.sprintKeys),
        milestoneKeys: keys(f.milestoneKeys),
        memberKeys: strings(f.memberKeys).filter((k) => k !== "__all__"),
    };
    return stateOfFilter(filter);
};

export const readStoredState = (projectId: number | string): PmFilterState => {
    try {
        const text = window.localStorage.getItem(storageKey(projectId));
        return text ? sanitizeState(JSON.parse(text)) : DEFAULT_PM_FILTER_STATE;
    } catch {
        return DEFAULT_PM_FILTER_STATE;
    }
};

export const writeStoredState = (projectId: number | string, state: PmFilterState): void => {
    try {
        if (!isNarrowing(state)) window.localStorage.removeItem(storageKey(projectId));
        else window.localStorage.setItem(storageKey(projectId), JSON.stringify(state));
    } catch {
        // A view preference: not worth failing for.
    }
};
