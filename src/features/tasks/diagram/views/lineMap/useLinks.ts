// Adding and removing "waits on" links from the Line map (MIP-3148): the dragged handle, the
// picker and the × all come through here, so each is one save with one Undo.
import { useCallback, useRef } from "react";

import { toast } from "../../../../../components/ui/feedback/toastStore";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { isOpenBlockerStatus } from "../../../utils/blockerStatus";
import { statuses } from "../../../utils/taskMeta";
import type { TaskGraphData } from "../../hooks/useTaskGraphData";
import { computeSchedule, type Schedule } from "../../utils/computeSchedule";
import { fitLabel } from "../../utils/lineMapGeometry";
import type { TaskInfo } from "./lineMapModel";
import { directLinkId, linkCheck, type LinkCheck } from "./linkRules";

/** A title inside a sentence is cut to about this width. */
const NAME_PX = 190;

/** Where a task stands: the part a link can change by itself. */
type Stand = { status: string; customStatusId: number | null };
/** The waiting task before a link change, and as the change left it. */
type Change = { before: Stand | null; left: Stand | null };

const sameStand = (a: Stand | null, b: Stand | null): boolean =>
    a?.status === b?.status && a?.customStatusId === b?.customStatusId;

type Options = {
    data: TaskGraphData;
    schedule: Schedule;
    info: Map<number, TaskInfo>;
    /** False for an archived project's task: its links cannot change. */
    canLink: (taskId: number) => boolean;
};

export const useLinks = (options: Options) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.lineMap;
    // The latest props: an Undo runs long after the render that offered it.
    const latest = useRef(options);
    latest.current = options;
    /** Saves run one after another, and the same one is never queued twice. */
    const queue = useRef<Promise<unknown>>(Promise.resolve());
    const waitingFor = useRef(new Set<string>());
    /** What a task was before the first link added here blocked it, and the latest such link. */
    const held = useRef(new Map<number, { stand: Stand; linkId: number }>());

    const standOf = useCallback((id: number): Stand | null => {
        const { data } = latest.current;
        const graph = data.getGraph?.() ?? data.graph;
        const row = graph?.tasks.find((r) => Number(r.id) === id);
        return row?.status
            ? { status: row.status, customStatusId: row.customStatusId ?? null }
            : null;
    }, []);

    const nameOf = useCallback((id: number) => {
        const task = latest.current.info.get(id);
        return fitLabel(task?.title || task?.displayId || `#${id}`, NAME_PX);
    }, []);
    const names = useCallback(
        (first: number, waiting: number) => ({ first: nameOf(first), waiting: nameOf(waiting) }),
        [nameOf]
    );

    const check = useCallback((first: number, waiting: number): LinkCheck => {
        const { data, schedule } = latest.current;
        return data.graph ? linkCheck(schedule, data.graph, first, waiting) : "self";
    }, []);
    /** Why a link cannot be added, in words; "" when it can. */
    const reason = useCallback(
        (first: number, waiting: number): string => {
            const verdict = check(first, waiting);
            if (verdict === "loop") return fmt(text.linkLoop, names(first, waiting));
            if (verdict === "already") return fmt(text.linkAlready, names(first, waiting));
            return "";
        },
        [check, names, text.linkLoop, text.linkAlready]
    );

    const save = useCallback(<T>(key: string, write: () => Promise<T>): Promise<T | null> => {
        if (waitingFor.current.has(key)) return Promise.resolve(null);
        waitingFor.current.add(key);
        const done = queue.current
            .then(() => {
                latest.current.data.setError?.(null);
                return write();
            })
            .finally(() => waitingFor.current.delete(key));
        queue.current = done.catch(() => null);
        return done;
    }, []);

    /** Where an Undo starts from, read again: the graph may be closed by now, or changed by
     *  someone else. */
    const freshStandOf = useCallback(
        async (id: number) => {
            await latest.current.data.refresh({ fit: false });
            return standOf(id);
        },
        [standOf]
    );

    /** After an Undo, puts back the status the server's link rule changed by itself (MIP-3169):
     *  it blocks a task that gains a blocker, and opens one that loses its last. `flipped` is
     *  which of the two the Undo caused. Nothing is written when the status was changed by hand
     *  since the change being undone (`undoFrom` is where the Undo started from). */
    const restore = useCallback(
        async (waiting: number, change: Change, undoFrom: Stand | null, flipped: string) => {
            const { before, left } = change;
            if (!before || !sameStand(undoFrom, left)) return;
            const now = standOf(waiting);
            if (now?.status !== flipped || sameStand(now, before)) return;
            await latest.current.data.changeTask(waiting, {
                status: before.status,
                statusCode: statuses.find((s) => s.status === before.status)?.code,
                customStatusId: before.customStatusId ?? undefined,
            });
        },
        [standOf]
    );

    /** The queued write of one new link. It asks again first: the links saved while it waited
     *  may have made it a loop, which the server does not refuse. `undoes` is the removal this
     *  link takes back, when it is an Undo. */
    const write = useCallback(
        (first: number, waiting: number, undoes?: Change) =>
            save(`add-${first}-${waiting}`, async () => {
                const { data, schedule } = latest.current;
                const graph = data.getGraph?.() ?? data.graph;
                if (!graph) return null;
                const verdict = linkCheck(
                    computeSchedule(graph, schedule.today ?? "", {
                        workingDays: schedule.workingDays,
                    }),
                    graph,
                    first,
                    waiting
                );
                if (verdict !== "ok") {
                    const words = names(first, waiting);
                    const why = verdict === "loop" ? text.linkLoop : text.linkAlready;
                    toast.warning(fmt(why, words), { id: "line-map-link" });
                    return null;
                }
                const now = undoes ? await freshStandOf(waiting) : standOf(waiting);
                // Still blocked by a link added here: that link's "before" still counts.
                const kept = held.current.get(waiting);
                const link = graph.dependencyEdges.find((e) => e.dependencyId === kept?.linkId);
                const stillHolds =
                    link != null && isOpenBlockerStatus(standOf(link.blockerTaskId)?.status);
                const before = kept && stillHolds && now?.status === "Blocked" ? kept.stand : now;
                const id = await data.addLink(first, waiting);
                if (id == null) return null;
                const left = standOf(waiting);
                if (undoes) await restore(waiting, undoes, now, "Blocked");
                else if (before) held.current.set(waiting, { stand: before, linkId: id });
                return { id, before, left };
            }),
        [save, names, standOf, freshStandOf, restore, text.linkLoop, text.linkAlready]
    );

    /** True once saved. A refused link says why and sends nothing. */
    const add = useCallback(
        async (first: number, waiting: number): Promise<boolean> => {
            const { canLink } = latest.current;
            if (!canLink(first) || !canLink(waiting)) return false;
            if (check(first, waiting) !== "ok") {
                const why = reason(first, waiting);
                if (why) toast.warning(why, { id: "line-map-link" });
                return false;
            }
            const words = names(first, waiting);
            const added = await write(first, waiting);
            if (!added) return false;
            const undo = () =>
                save(`drop-${added.id}`, async () => {
                    const from = await freshStandOf(waiting);
                    const ok = await latest.current.data.removeLink(added.id, waiting);
                    if (ok) await restore(waiting, added, from, "Open");
                    return ok;
                });
            toast.undoable(fmt(text.linkAdded, words), () => void undo(), {
                id: `line-map-link-${first}-${waiting}`,
            });
            return true;
        },
        [check, reason, names, save, write, freshStandOf, restore, text.linkAdded]
    );

    /** The saved link to remove for this arrow, or null when there is none to remove here. */
    const removable = useCallback((first: number, waiting: number): number | null => {
        const { data, canLink } = latest.current;
        if (!data.graph || !canLink(first) || !canLink(waiting)) return null;
        return directLinkId(data.graph, first, waiting);
    }, []);

    const remove = useCallback(
        async (first: number, waiting: number): Promise<void> => {
            const id = removable(first, waiting);
            if (id == null) return;
            const words = names(first, waiting);
            const removed = await save(`drop-${id}`, async () => {
                const before = standOf(waiting);
                if (!(await latest.current.data.removeLink(id, waiting))) return null;
                held.current.delete(waiting);
                return { before, left: standOf(waiting) };
            });
            if (!removed) return;
            const undo = () => void write(first, waiting, removed);
            toast.undoable(fmt(text.linkRemoved, words), undo, {
                id: `line-map-link-${first}-${waiting}`,
            });
        },
        [removable, names, save, write, standOf, text.linkRemoved]
    );

    const canLink = useCallback((taskId: number) => latest.current.canLink(taskId), []);

    return { check, reason, names, add, remove, removable, canLink };
};

export type LinksApi = ReturnType<typeof useLinks>;
