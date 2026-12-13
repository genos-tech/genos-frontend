// What the Line map draws, worked out once from the schedule and the loaded graph (MIP-3116).
import { useMemo } from "react";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { formatMonthDay, todayCalendarIso } from "../../../../../utils/calendarDate";
import type { TaskGraph } from "../../types";
import type { Schedule, ScheduledTask, TargetSource } from "../../utils/computeSchedule";
import { layoutLineMap, type LineMap } from "../../utils/layoutLineMap";
import { lineMapFacts, type LineMapFacts } from "../../utils/lineMapFacts";
import type { WorkingDays } from "../../utils/workingDays";
import { lookOf } from "./statusLook";
import { withFinished } from "./withFinished";

export const MAX_LINES = 12;
/** With more arrows than this, those off the chain fade so the chains can be followed. */
export const DENSE_LINKS = 8;

export type TaskInfo = {
    taskId: number;
    displayId: string;
    title: string;
    projectId: string;
    assigneeId: string | null;
    assigneeName: string | null;
    status: string;
    scheduled: ScheduledTask;
    startDate: string | null;
    dueDate: string | null;
    /** A closed task, on the map because closed tasks are shown. */
    done: boolean;
    /** Open tasks outside this graph that this one waits on, and that wait on it. */
    outsideWaits: OutsideTask[];
    outsideHolds: OutsideTask[];
    /** What still runs when its start date comes, by display id (MIP-3227). */
    overlapWith?: string[];
    /** Its start date is before its milestone's. */
    beforeMilestone?: boolean;
};

/** `from`: the milestone (or else the project) an outside task sits in, when known. */
export type OutsideTask = { taskId: number; displayId: string; title: string; from?: string };

export type LineMapModel = {
    map: LineMap;
    visibleCount: number;
    /** The chain that sets the end date (drawn thicker), and its links as "from-to". */
    critical: ReadonlySet<number>;
    criticalLinks: ReadonlySet<string>;
    /** How many lines are drawn before "show the rest". */
    firstCount: number;
    /** True when some links could not be loaded. */
    linksMissing: boolean;
    info: Map<number, TaskInfo>;
    /** The tasks a chain reaches from `taskId`: itself, everything it waits on and everything
     *  that waits on it, step by step. */
    chainOf: (taskId: number) => Set<number>;
    todayIso: string;
    /** The project's working days: the others are shaded. */
    workingDays?: WorkingDays;
    targetSource: TargetSource;
    /** The date the map is drawn against with its own line: a due date or a sprint end. */
    deadline: { iso: string; kind: "due" | "sprint" } | null;
    /** What the summary and "How sure is this?" say. */
    facts: LineMapFacts;
    /** The graph is a milestone's, not a task's. */
    isMilestone: boolean;
};

const outsideName = (row: object | undefined): string | undefined => {
    const r = row as { milestoneName?: string | null; projectName?: string | null } | undefined;
    return r?.milestoneName || r?.projectName || undefined;
};

export const useLineMapModel = (
    schedule: Schedule,
    graph: TaskGraph | null,
    showAll: boolean,
    hideClosed = true
): LineMapModel => {
    // What is drawn: the open work, with the closed tasks on their lines while they are shown.
    const drawn = useMemo(
        () =>
            !hideClosed && graph
                ? withFinished(schedule, graph, schedule.today ?? todayCalendarIso())
                : { schedule, finished: new Set<number>() },
        [schedule, graph, hideClosed]
    );
    const map = useMemo(() => layoutLineMap(drawn.schedule, { maxLines: MAX_LINES }), [drawn]);
    const info = useMemo(() => {
        const rows = new Map<number, NonNullable<TaskGraph["tasks"]>[number]>();
        for (const r of graph?.tasks ?? []) if (r.id != null) rows.set(Number(r.id), r);
        const ghosts = new Map<number, NonNullable<TaskGraph["externalTasks"]>[number]>();
        for (const r of graph?.externalTasks ?? []) if (r.id != null) ghosts.set(Number(r.id), r);
        const outside = (ids: number[] = []): OutsideTask[] =>
            ids.map((id) => ({
                taskId: id,
                displayId: ghosts.get(id)?.displayId ?? `#${id}`,
                title: ghosts.get(id)?.title ?? "",
                from: outsideName(ghosts.get(id)),
            }));
        const out = new Map<number, TaskInfo>();
        const rootIsMilestone = rows.get(Number(graph?.rootTaskId))?.isMilestone === true;
        for (const d of drawn.schedule.tasks) {
            // What a stop says comes from the open schedule: nothing waits on a closed task.
            const s = schedule.byId.get(d.taskId) ?? { ...d, waitingOn: [] };
            const row = rows.get(s.taskId);
            out.set(s.taskId, {
                taskId: s.taskId,
                displayId: s.displayId ?? `#${s.taskId}`,
                title: s.title ?? "",
                projectId: String(row?.projectId ?? ""),
                assigneeId: s.assigneeId,
                assigneeName: row?.assigneeName ?? null,
                status: row?.status ?? "",
                scheduled: s,
                startDate: row?.startDate ?? null,
                dueDate: row?.dueDate ?? null,
                done: drawn.finished.has(s.taskId),
                outsideWaits: outside(s.outsideBlockerIds),
                outsideHolds: outside(s.outsideHeldUpIds),
                overlapWith: (s.overlapping ?? []).map(
                    (id) => schedule.byId.get(id)?.displayId ?? `#${id}`
                ),
                beforeMilestone:
                    rootIsMilestone &&
                    !!s.savedStart &&
                    !!schedule.rootStart &&
                    s.savedStart < schedule.rootStart,
            });
        }
        return out;
    }, [drawn, schedule, graph]);
    const chainOf = useMemo(() => {
        const down = new Map<number, number[]>();
        for (const s of drawn.schedule.tasks)
            for (const p of s.waitingOn) {
                const list = down.get(p);
                if (list) list.push(s.taskId);
                else down.set(p, [s.taskId]);
            }
        return (taskId: number): Set<number> => {
            const seen = new Set<number>([taskId]);
            const walk = (start: number, next: (id: number) => readonly number[]) => {
                const stack = [start];
                while (stack.length) {
                    const cur = stack.pop() as number;
                    for (const n of next(cur)) {
                        if (seen.has(n)) continue;
                        seen.add(n);
                        stack.push(n);
                    }
                }
            };
            walk(taskId, (id) => drawn.schedule.byId.get(id)?.waitingOn ?? []);
            walk(taskId, (id) => down.get(id) ?? []);
            return seen;
        };
    }, [drawn]);
    const facts = useMemo(() => lineMapFacts(schedule, map, graph), [schedule, map, graph]);
    const critical = useMemo(() => new Set(facts.chain), [facts]);
    const criticalLinks = useMemo(
        () => new Set(facts.chain.slice(1).map((to, i) => `${facts.chain[i]}-${to}`)),
        [facts]
    );
    // The chain the summary names is always drawn, also when it is not among the tightest.
    // Lines of closed tasks alone come last. While every open line is on screen they are too,
    // so showing closed tasks is never a change the person cannot see.
    const openLines = map.lines.filter((l) => l.taskIds.some((id) => !drawn.finished.has(id)));
    const firstCount =
        openLines.length <= MAX_LINES
            ? map.lines.length
            : Math.max(
                  map.visibleLineCount,
                  ...facts.chain.map((id) => (map.stopByTaskId.get(id)?.line ?? -1) + 1)
              );
    const visibleCount = showAll ? map.lines.length : firstCount;
    const isMilestone =
        graph?.tasks.find((r) => String(r.id) === String(graph.rootTaskId))?.isMilestone === true;
    const { targetSource, target } = schedule;
    const deadline: LineMapModel["deadline"] =
        target != null && (targetSource === "rootDue" || targetSource === "sprintEnd")
            ? { iso: target, kind: targetSource === "rootDue" ? "due" : "sprint" }
            : null;
    return {
        map,
        visibleCount,
        firstCount,
        critical,
        criticalLinks,
        linksMissing: graph?.dependenciesIncomplete === true,
        info,
        chainOf,
        targetSource,
        deadline,
        facts,
        isMilestone,
        todayIso: todayCalendarIso(),
        workingDays: schedule.workingDays,
    };
};

/** The words of a task's spare days ("2 days spare", "no spare day", "1 day over"). */
export const useLineMapText = () => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    const dateText = (iso: string | null): string =>
        iso == null ? "" : (formatMonthDay(iso, locale) ?? iso);
    const spareText = (spare: number | null): string => {
        if (spare == null) return "";
        if (spare < 0) return fmt(text.over, { count: -spare });
        if (spare === 0) return text.noSpare;
        return fmt(text.spare, { count: spare });
    };
    /** The word for a closed task, in place of its date and spare days. */
    const doneText = t.tasks.diagram.runway.groupDone;
    const dateOf = (task: TaskInfo): string => {
        if (task.done) return doneText;
        const d = dateText(task.scheduled.end);
        return task.scheduled.estimated ? `~${d}` : d;
    };
    /** What the dot's shape says, in words. */
    const lookText = (task: TaskInfo): string =>
        ({
            todo: text.legendTodo,
            doing: text.inProgress,
            waiting: text.legendWait,
            done: doneText,
        })[lookOf(task)];
    /** The accessible name of a stop: id, title, date, spare days and status. */
    const nameOf = (task: TaskInfo): string => {
        if (task.done) return `${task.displayId}, ${task.title}, ${doneText}`;
        const d = dateText(task.scheduled.end);
        const date = task.scheduled.estimated ? fmt(text.dateWorkedOut, { date: d }) : d;
        const base = fmt(text.stopName, {
            id: task.displayId,
            title: task.title,
            date,
            spare: spareText(task.scheduled.spareDays),
        });
        return [base, task.scheduled.late && text.late, lookText(task)].filter(Boolean).join(", ");
    };
    /** Where a task's finish date comes from: estimated, past due, moved by a blocker, or set. */
    const dateTip = (task: TaskInfo): string => {
        const s = task.scheduled;
        if (s.estimated) return text.tips.estimatedDate;
        const due = dateText(task.dueDate);
        if (s.startsAfterDue) return fmt(text.tips.startAfterDue, { due });
        if (s.pushed && !s.overdue) return fmt(text.tips.pushedDate, { due });
        if (s.late) return fmt(text.tips.lateDate, { due });
        if (due && due !== dateText(s.end)) return fmt(text.tips.pushedDate, { due });
        return text.tips.dueDate;
    };
    /** What "spare" counts here, which depends on the date the map is measured against. */
    const spareTip = (target: TargetSource, spare: number | null): string => {
        if (spare != null && spare < 0) return text.tips.over;
        if (target === "rootDue") return text.tips.spareDue;
        if (target === "sprintEnd") return text.tips.spareSprint;
        return text.tips.spareLatest;
    };
    /** "Waits on A, B" for what a task waits on, in this graph and outside it. */
    const waitsText = (
        task: TaskInfo,
        info: Map<number, TaskInfo>,
        isMilestone: boolean
    ): string => {
        const where = isMilestone ? text.outside.milestone : text.outside.task;
        const names = [
            ...task.scheduled.waitingOn.map((id) => info.get(id)?.displayId ?? `#${id}`),
            ...task.outsideWaits.map((o) => `${o.displayId} (${o.from ?? where})`),
        ];
        return names.length ? fmt(text.outside.waits, { tasks: names.join(", ") }) : "";
    };
    /** What goes between two sentences: Japanese and Chinese full stops need no space. */
    const gap = locale === "ja" || locale === "zh" ? "" : " ";
    return {
        text,
        gap,
        doneText,
        dateText,
        spareText,
        dateOf,
        nameOf,
        lookText,
        dateTip,
        spareTip,
        waitsText,
    };
};
