// Removing a line of the task graph (MIP-3190): the line leaves at once behind an Undo toast, and
// the write is sent only when the toast has gone. So Undo sends nothing and everything (the
// parent, the milestone, the statuses) is exactly as it was.
import { useCallback, useMemo, useRef } from "react";
import type { Edge } from "@xyflow/react";

import { useAuth } from "../../../../context/authState";
import {
    flushUndoables,
    runUndoable,
    useUndoHidden,
} from "../../../../hooks/common/useUndoableAction";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { patchTaskFields } from "../services/patchTaskFields";
import { removeDependencyOnExit, removeParentOnExit } from "../services/removeLineOnExit";
import type { TaskGraph } from "../types";
import { fitLabel } from "../utils/lineMapGeometry";
import type { TaskGraphData } from "./useTaskGraphData";

const PREFIX = "line:";
/** A title inside the toast's sentence is cut to about this width, as on the Line map. */
const NAME_PX = 190;

type LineData = {
    kind: "dependency" | "structure";
    dependencyId?: number;
    blockedTaskId?: number;
    childTaskId?: number;
    parentTaskId?: number;
    sourceTitle?: string | null;
    targetTitle?: string | null;
};

type Options = {
    data: TaskGraphData;
    /** Draws what the server has, then says why the write did not go through. */
    refused: (reason: string) => Promise<void>;
    /** Runs when the removal is saved, before the lines are let go of. */
    onRemoved: (edgeIds: ReadonlySet<string>) => void;
    /** Reads again what shows these tasks outside the graph. */
    reload: () => void;
};

export const useLineRemoval = (options: Options) => {
    const { accessToken } = useAuth();
    const { t } = useTranslation(withTasks);
    // The latest of everything: the write runs up to 8 s after the key was pressed.
    const latest = useRef({ ...options, accessToken, t });
    latest.current = { ...options, accessToken, t };
    const sending = useRef<Promise<unknown>>(Promise.resolve());

    const hidden = useUndoHidden();
    const removedIds = useMemo(
        () =>
            new Set(
                [...hidden]
                    .filter((key) => key.startsWith(PREFIX))
                    .flatMap((key) => key.slice(PREFIX.length).split("|"))
            ),
        [hidden]
    );

    const removeLines = useCallback((edges: Edge[]) => {
        const lines = edges.map((e) => ({ id: e.id, ...(e.data as unknown as LineData) }));
        if (lines.length === 0) return;
        const { t } = latest.current;
        const text = t.tasks.diagram;
        const name = (title?: string | null) => fitLabel(title || text.untitled, NAME_PX);
        const [one] = lines;
        const message =
            lines.length > 1
                ? fmt(text.linesRemoved, { count: lines.length })
                : one.kind === "dependency"
                  ? fmt(text.lineMap.linkRemoved, {
                        first: name(one.sourceTitle),
                        waiting: name(one.targetTitle),
                    })
                  : fmt(text.parentRemoved, {
                        parent: name(one.sourceTitle),
                        child: name(one.targetTitle),
                    });
        const ids = lines.map((line) => line.id);
        // Each child's milestone as it is now, to tell a later move apart.
        const milestoneOf = (graph: TaskGraph | null | undefined, id: number) =>
            graph?.tasks.find((r) => Number(r.id) === id)?.milestoneId ?? null;
        const at = latest.current.data.getGraph();
        const milestones = new Map(
            lines.map((line) => [line.id, milestoneOf(at, line.childTaskId!)])
        );

        const write = async () => {
            const { data, accessToken, refused, reload, t } = latest.current;
            const failed = t.tasks.diagram.errors.update;
            // Said by `refused` or by `removeLink`; the toast below says it did not happen.
            let reason = "";
            let ok = true;
            let parents = false;
            // The write waited: read the tree again, so a parent set meanwhile is not undone.
            let fresh: TaskGraph | null = null;
            if (lines.some((line) => line.kind === "structure")) {
                fresh = await data.refresh({ fit: false, layout: false });
                if (!fresh) {
                    await refused(failed);
                    throw new Error(failed);
                }
            }
            for (const line of lines) {
                if (line.kind === "dependency") {
                    // Also reads again the statuses the server's link rule may have flipped.
                    if (!(await data.removeLink(line.dependencyId!, line.blockedTaskId!)))
                        ok = false;
                } else {
                    const child = fresh!.tasks.find((r) => Number(r.id) === line.childTaskId);
                    // Already under something else: there is nothing left to remove.
                    if (!child || Number(child.parentTaskId) !== line.parentTaskId) continue;
                    const moved =
                        milestoneOf(fresh, line.childTaskId!) !== milestones.get(line.id);
                    const res = await patchTaskFields(
                        line.childTaskId!,
                        { parent_task_id: null, ...(moved ? {} : { milestone: null }) },
                        accessToken,
                        { suppressErrorToast: true }
                    );
                    parents = true;
                    if (!res.ok) {
                        ok = false;
                        reason = res.error ?? failed;
                    }
                }
            }
            if (!ok) {
                await refused(reason || failed);
                throw new Error(reason || failed);
            }
            if (parents) await data.refresh({ fit: false });
            reload();
        };

        runUndoable({
            key: `${PREFIX}${ids.join("|")}`,
            message,
            errorMessage: text.errors.update,
            releaseOnCommit: true,
            commit: () => {
                const done = write();
                sending.current = done.catch(() => undefined);
                return done;
            },
            onCommitted: () => latest.current.onRemoved(new Set(ids)),
            onExit: () => {
                const { accessToken } = latest.current;
                for (const line of lines) {
                    if (line.kind === "dependency")
                        removeDependencyOnExit(accessToken, line.dependencyId!);
                    else removeParentOnExit(accessToken, line.childTaskId!);
                }
            },
        });
    }, []);

    /** Before a line is added or moved: a removal still waiting is sent first, or it could
     *  take the new line away when its toast goes. */
    const settle = useCallback(async () => {
        flushUndoables("next");
        await sending.current;
    }, []);

    return { removedIds, removeLines, settle };
};
