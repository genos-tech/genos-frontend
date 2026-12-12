// Adding and removing "waits on" links from the Line map (MIP-3148): the dragged handle, the
// picker and the × all come through here, so each is one save with one Undo.
import { useCallback, useRef } from "react";

import { toast } from "../../../../../components/ui/feedback/toastStore";
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import type { TaskGraphData } from "../../hooks/useTaskGraphData";
import { computeSchedule, type Schedule } from "../../utils/computeSchedule";
import { fitLabel } from "../../utils/lineMapGeometry";
import type { TaskInfo } from "./lineMapModel";
import { directLinkId, linkCheck, type LinkCheck } from "./linkRules";

/** A title inside a sentence is cut to about this width. */
const NAME_PX = 190;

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

    /** The queued write of one new link. It asks again first: the links saved while it waited
     *  may have made it a loop, which the server does not refuse. */
    const write = useCallback(
        (first: number, waiting: number) =>
            save(`add-${first}-${waiting}`, () => {
                const { data, schedule } = latest.current;
                const graph = data.getGraph?.() ?? data.graph;
                if (!graph) return Promise.resolve(null);
                const verdict = linkCheck(
                    computeSchedule(graph, schedule.today ?? ""),
                    graph,
                    first,
                    waiting
                );
                if (verdict !== "ok") {
                    const words = names(first, waiting);
                    const why = verdict === "loop" ? text.linkLoop : text.linkAlready;
                    toast.warning(fmt(why, words), { id: "line-map-link" });
                    return Promise.resolve(null);
                }
                return data.addLink(first, waiting);
            }),
        [save, names, text.linkLoop, text.linkAlready]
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
            const id = await write(first, waiting);
            if (id == null) return false;
            toast.undoable(
                fmt(text.linkAdded, words),
                () => void save(`drop-${id}`, () => latest.current.data.removeLink(id, waiting)),
                { id: `line-map-link-${first}-${waiting}` }
            );
            return true;
        },
        [check, reason, names, save, write, text.linkAdded]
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
            const ok = await save(`drop-${id}`, () => latest.current.data.removeLink(id, waiting));
            if (!ok) return;
            toast.undoable(fmt(text.linkRemoved, words), () => void write(first, waiting), {
                id: `line-map-link-${first}-${waiting}`,
            });
        },
        [removable, names, save, write, text.linkRemoved]
    );

    const canLink = useCallback((taskId: number) => latest.current.canLink(taskId), []);

    return { check, reason, names, add, remove, removable, canLink };
};

export type LinksApi = ReturnType<typeof useLinks>;
