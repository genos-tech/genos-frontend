// What the Line map draws, worked out once from the schedule and the loaded graph (MIP-3116).
import { useMemo } from "react";

import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { g } from "../../../../../theme/tokens";
import { formatMonthDay, todayCalendarIso } from "../../../../../utils/calendarDate";
import type { TaskGraph } from "../../types";
import type { Schedule, ScheduledTask, TargetSource } from "../../utils/computeSchedule";
import { layoutLineMap, type LineMap, type LineMapLine } from "../../utils/layoutLineMap";
import { lineMapFacts, type LineMapFacts } from "../../utils/lineMapFacts";

export const MAX_LINES = 12;

export type TaskInfo = {
    taskId: number;
    displayId: string;
    title: string;
    assigneeId: string | null;
    assigneeName: string | null;
    status: string;
    scheduled: ScheduledTask;
    startDate: string | null;
    dueDate: string | null;
    /** Open tasks outside this graph that this one waits on, and that wait on it. */
    outsideWaits: OutsideTask[];
    outsideHolds: OutsideTask[];
};

export type OutsideTask = { taskId: number; displayId: string; title: string };

export type LineMapModel = {
    map: LineMap;
    visibleCount: number;
    /** How many lines are drawn before "show the rest". */
    firstCount: number;
    /** True when some links could not be loaded. */
    linksMissing: boolean;
    info: Map<number, TaskInfo>;
    /** The tasks a chain reaches from `taskId`: itself, everything it waits on and everything
     *  that waits on it, step by step. */
    chainOf: (taskId: number) => Set<number>;
    todayIso: string;
    targetSource: TargetSource;
    /** What the summary and "How sure is this?" say. */
    facts: LineMapFacts;
    /** The graph is a milestone's, not a task's. */
    isMilestone: boolean;
};

/** Colour of a line: red when it cannot slip, amber with one spare day, else a chart colour. */
export const lineColor = (line: LineMapLine): string => {
    if (line.spareDays != null && line.spareDays <= 0) return g.danger.solid;
    if (line.spareDays === 1) return g.warning.solid;
    // Not series2: it is amber, which here means "one spare day".
    const palette = [g.chart.series1, g.chart.series3, g.chart.series4];
    return palette[line.index % palette.length];
};

export const useLineMapModel = (
    schedule: Schedule,
    graph: TaskGraph | null,
    showAll: boolean
): LineMapModel => {
    const map = useMemo(() => layoutLineMap(schedule, { maxLines: MAX_LINES }), [schedule]);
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
            }));
        const out = new Map<number, TaskInfo>();
        for (const s of schedule.tasks) {
            const row = rows.get(s.taskId);
            out.set(s.taskId, {
                taskId: s.taskId,
                displayId: s.displayId ?? `#${s.taskId}`,
                title: s.title ?? "",
                assigneeId: s.assigneeId,
                assigneeName: row?.assigneeName ?? null,
                status: row?.status ?? "",
                scheduled: s,
                startDate: row?.startDate ?? null,
                dueDate: row?.dueDate ?? null,
                outsideWaits: outside(s.outsideBlockerIds),
                outsideHolds: outside(s.outsideHeldUpIds),
            });
        }
        return out;
    }, [schedule, graph]);
    const chainOf = useMemo(() => {
        const down = new Map<number, number[]>();
        for (const s of schedule.tasks)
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
            walk(taskId, (id) => schedule.byId.get(id)?.waitingOn ?? []);
            walk(taskId, (id) => down.get(id) ?? []);
            return seen;
        };
    }, [schedule]);
    const facts = useMemo(() => lineMapFacts(schedule, map, graph), [schedule, map, graph]);
    // The chain the summary names is always drawn, also when it is not among the tightest.
    const firstCount = Math.max(map.visibleLineCount, (facts.deciding?.line.index ?? -1) + 1);
    const visibleCount = showAll ? map.lines.length : firstCount;
    const isMilestone =
        graph?.tasks.find((r) => String(r.id) === String(graph.rootTaskId))?.isMilestone === true;
    const { targetSource } = schedule;
    return {
        map,
        visibleCount,
        firstCount,
        linksMissing: graph?.dependenciesIncomplete === true,
        info,
        chainOf,
        targetSource,
        facts,
        isMilestone,
        todayIso: todayCalendarIso(),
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
    const dateOf = (task: TaskInfo): string => {
        const d = dateText(task.scheduled.end);
        return task.scheduled.estimated ? `~${d}` : d;
    };
    /** The accessible name of a stop: id, title, date and spare days (late says so). */
    const nameOf = (task: TaskInfo): string => {
        const d = dateText(task.scheduled.end);
        const date = task.scheduled.estimated ? fmt(text.dateWorkedOut, { date: d }) : d;
        const base = fmt(text.stopName, {
            id: task.displayId,
            title: task.title,
            date,
            spare: spareText(task.scheduled.spareDays),
        });
        return task.scheduled.late ? `${base}, ${text.late}` : base;
    };
    /** Where a task's finish date comes from: estimated, past due, moved by a blocker, or set. */
    const dateTip = (task: TaskInfo): string => {
        const s = task.scheduled;
        if (s.estimated) return text.tips.estimatedDate;
        const due = dateText(task.dueDate);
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
            ...task.outsideWaits.map((o) => `${o.displayId} (${where})`),
        ];
        return names.length ? fmt(text.outside.waits, { tasks: names.join(", ") }) : "";
    };
    /** A stop's tooltip: the task, its date and spare days, then what each of the two means. */
    const stopTip = (
        task: TaskInfo,
        target: TargetSource,
        info: Map<number, TaskInfo>,
        isMilestone: boolean
    ): string => {
        const s = task.scheduled;
        const spare = spareText(s.spareDays);
        const facts = [dateOf(task), s.late ? text.late : "", spare].filter(Boolean).join(" · ");
        return [
            `${task.displayId} ${task.title}`,
            facts,
            waitsText(task, info, isMilestone),
            dateTip(task),
            spare ? spareTip(target, s.spareDays) : "",
        ]
            .filter(Boolean)
            .join("\n");
    };
    /** What goes between two sentences: Japanese and Chinese full stops need no space. */
    const gap = locale === "ja" || locale === "zh" ? "" : " ";
    return {
        text,
        gap,
        dateText,
        spareText,
        dateOf,
        nameOf,
        dateTip,
        spareTip,
        stopTip,
        waitsText,
    };
};
