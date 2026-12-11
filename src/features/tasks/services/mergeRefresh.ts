import type { TaskProps } from "../../../types/tasks";
import { storedFieldsOf } from "./taskSaveFields";

/**
 * The server's copy of a task laid over the copy on screen, which the person changed after
 * `shown` was drawn (MIP-3027).
 *
 * A refresh used to replace the shown copy only while it was the very object drawn; any edit
 * in between (a status pick, a tag) made the pane drop the server's answer for the rest of the
 * visit. Now each field takes the server's value when it is still what was drawn, and keeps
 * the person's edit when it is not.
 *
 * The record of what the copy was read with (`storedFields`, what a save compares against)
 * follows: a field taken from the server, or edited to what the server holds, takes the
 * server's record, so the merge alone is never sent as an edit; an edit the server does not
 * hold keeps the old record, so the next save still sends it.
 *
 * The description is left as it is on screen: how a body loads does not change here (the
 * collaborative editor brings the stored text itself), and words still being saved are never
 * put at risk by a refresh.
 */
const merged = new WeakSet<TaskProps>();

/** Was `task` built by `mergeRefresh`: a server answer that already keeps the person's edits. */
export const isMergedRefresh = (task: TaskProps | undefined): boolean =>
    task != null && merged.has(task);

const same = (a: unknown, b: unknown): boolean => {
    if (a === b) return true;
    try {
        return JSON.stringify(a) === JSON.stringify(b);
    } catch {
        return false;
    }
};

const recordOf = (task: TaskProps): Record<string, string> | undefined =>
    task.storedFields ?? storedFieldsOf(task);

export const mergeRefresh = (
    current: TaskProps,
    shown: TaskProps,
    fresh: TaskProps
): TaskProps => {
    const cur = current as unknown as Record<string, unknown>;
    const was = shown as unknown as Record<string, unknown>;
    const now = fresh as unknown as Record<string, unknown>;

    const next: Record<string, unknown> = { ...cur };
    let changed = false;
    for (const key of new Set([...Object.keys(now), ...Object.keys(was)])) {
        if (key === "storedFields" || key === "body") continue;
        if (!same(cur[key], was[key]) || same(cur[key], now[key])) continue;
        next[key] = now[key];
        changed = true;
    }

    // The record, per save field.
    const curFields = storedFieldsOf(current);
    const wasFields = storedFieldsOf(shown);
    const nowFields = storedFieldsOf(fresh);
    const nowRecord = recordOf(fresh);
    let storedFields: Record<string, string> | undefined;
    if (curFields && wasFields && nowFields && nowRecord && current.storedFields) {
        storedFields = { ...current.storedFields };
        for (const key of new Set([...Object.keys(curFields), ...Object.keys(nowFields)])) {
            const untouched = curFields[key] === wasFields[key];
            const heldByServer = curFields[key] === nowFields[key];
            if (!untouched && !heldByServer) continue;
            if (key in nowRecord) storedFields[key] = nowRecord[key];
            else delete storedFields[key];
        }
    }
    const sameRecord =
        storedFields != null &&
        current.storedFields != null &&
        Object.keys(storedFields).length === Object.keys(current.storedFields).length &&
        Object.keys(storedFields).every((k) => storedFields![k] === current.storedFields![k]);
    if (!changed && sameRecord) return current;

    const result = { ...next, storedFields } as unknown as TaskProps;
    merged.add(result);
    return result;
};
