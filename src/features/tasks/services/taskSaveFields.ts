import { TaskProps } from "../../../types/tasks";

// What a task save carries besides the task's identity and its description, keyed as the PUT
// sends it (MIP-2917). Shared by the save and by the record of what a copy was loaded with, so
// the two always describe a field the same way.
//
// `sendStartDate: false` leaves `start_date` out: the save does not edit it (see the option on
// `sendUpdatedSpecificTask`).
export const taskSaveFields = (
    task: TaskProps,
    sendStartDate = true
): Record<string, unknown> => ({
    thread_id: task.threadId,
    parent_task_id: task.parentTaskId,
    // Nullable per `TaskProps.assignee: UserProps | null`.
    assignee: task.assignee?.userId ?? null,
    // A task whose reporter was hard-deleted comes back from the server with
    // `reporter: null` (SET_NULL) although it is typed non-null. Send null: the PUT
    // drops a null, so the stored reporter is left alone.
    reporter: task.reporter?.userId ?? null,
    title: task.title,
    priority: task.priority?.priority ?? null,
    effort_level: task.effortLevel?.level ?? null,
    status: task.status?.status ?? null,
    due_date: task.dueDate !== "" ? task.dueDate : null,
    // Three states, and the server treats them differently:
    //   - a date string  -> set it;
    //   - `null`         -> the user CLEARED it, and the PUT
    //                       clears the stored date (MIP-912);
    //   - `undefined`    -> this object does not carry the
    //                       field (a pre-field IndexedDB entry,
    //                       a partial task): OMIT the key so
    //                       the stored date is left alone.
    ...(sendStartDate && task.startDate !== undefined ? { start_date: task.startDate } : {}),
    links: task.links,
    tags: task.tags,
    // `milestone` goes even when null, so the backend can tell "key absent" (no change) from
    // "explicit clear": the PUT handler's milestone bridge runs after `serializer.save()` and
    // uses the key's presence to decide whether to update `parent_task_id` / `root_task_id`
    // and cascade `milestone_id` to descendant sub-tasks.
    //
    // `sprint` keeps its conditional spread because the backend's None-strip still owns
    // sprint clearing semantics (no bridge needed there).
    milestone: task.milestoneId ?? null,
    ...(task.sprintId != null ? { sprint: task.sprintId } : {}),
    // The custom-field value map ONLY when the copy carries one. `undefined` means "never
    // loaded" (a pre-deploy IDB cache entry, a caller that built a partial TaskProps):
    // sending {} in that state would CLEAR the server-side values. The backend treats an
    // absent key as "no change" and a dict as a wholesale replace (mirroring tags).
    ...(task.customFieldValues != null ? { custom_field_values: task.customFieldValues } : {}),
    // Collaborators (user-id array). Same omit-when-undefined guard: `undefined` means a
    // partial TaskProps that never loaded the field, so the key is OMITTED (absent = no
    // change) rather than `[]` (which the backend reads as an explicit clear).
    ...(task.collaborators != null
        ? { collaborators: task.collaborators.map((c) => c.userId) }
        : {}),
});

// The fields that place a task in the tree. The server reads them together (a milestone next
// to a parent that contradicts it is a stale echo, MIP-1168), so a save that changes one of
// them sends all of them, as every save did before.
const TREE_FIELDS = ["parent_task_id", "milestone", "sprint"];

// Ids are compared without case: the server answers user ids in lower case.
const ID_FIELDS = new Set(["assignee", "reporter", "collaborators", "thread_id"]);

// JSON with object keys in a fixed order, so two equal values read the same.
const stable = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(stable);
    if (value && typeof value === "object") {
        return Object.fromEntries(
            Object.keys(value as Record<string, unknown>)
                .sort()
                .map((k) => [k, stable((value as Record<string, unknown>)[k])])
        );
    }
    return value;
};

const isEmpty = (value: unknown): boolean =>
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "object" &&
        !Array.isArray(value) &&
        Object.keys(value as Record<string, unknown>).length === 0);

// One field's value as a comparable string. "" and null say the same thing to the server (an
// empty date, priority or status is not written), and a number and its digits are one id. An
// empty list or map is empty too: the task read answers a stored null as [] or {}, the save's
// answer as null.
const fingerprintValue = (key: string, value: unknown): string => {
    if (isEmpty(value)) return "null";
    if (typeof value === "number") return JSON.stringify(String(value));
    if (key === "collaborators" && Array.isArray(value)) {
        return JSON.stringify(value.map((id) => String(id).toLowerCase()).sort());
    }
    if (ID_FIELDS.has(key)) return JSON.stringify(String(value).toLowerCase());
    return JSON.stringify(stable(value));
};

const fingerprint = (fields: Record<string, unknown>): Record<string, string> =>
    Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fingerprintValue(k, v)]));

// What a copy of the task held, field by field, when it was read from the server or last
// saved: kept on the copy as `storedFields`, so a save can send only what the person changed
// since. Undefined when the copy cannot be read (a partial object): the save then sends every
// field, as it always did.
export const storedFieldsOf = (task: TaskProps): Record<string, string> | undefined => {
    try {
        return fingerprint(taskSaveFields(task));
    } catch {
        return undefined;
    }
};

// The fields of `fields` that differ from what the copy was read with. Without a record of
// that (a copy built in the app, an old cache row) every field goes, as before.
//
// `alsoSend` are fields that go whatever the record says, with what the copy holds now: those
// a save of this task that has not answered yet is carrying (a change back to the recorded
// value made meanwhile would otherwise be left out, and the server would keep the first
// pick), and those the caller knows the person edited.
export const changedSaveFields = (
    fields: Record<string, unknown>,
    stored: Record<string, string> | undefined,
    alsoSend: ReadonlySet<string> = new Set()
): Record<string, unknown> => {
    if (!stored) return fields;
    const changed: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
        if (stored[key] !== fingerprintValue(key, value) || alsoSend.has(key)) {
            changed[key] = value;
        }
    }
    if (TREE_FIELDS.some((key) => key in changed)) {
        for (const key of TREE_FIELDS) if (key in fields) changed[key] = fields[key];
    }
    return changed;
};

// The record of a copy after a save of `sent` stored: what it held, with the sent fields as
// they are now on the server. The server's answer wins where it carries the field: it may have
// stored something else than was sent (a cleaned custom-field map, a parent the milestone
// bridge settled, a null it ignored). Fields the save did not send keep their record: the
// copy still shows what it was read with, and a newer stored value must not make that look
// like an edit.
export const storedFieldsAfterSave = (
    stored: Record<string, string> | undefined,
    sent: Record<string, unknown>,
    serverTask?: Record<string, unknown> | null
): Record<string, string> => {
    const next = { ...(stored ?? {}) };
    for (const [key, value] of Object.entries(sent)) {
        next[key] =
            serverTask && key in serverTask
                ? fingerprintValue(key, serverTask[key])
                : fingerprintValue(key, value);
    }
    return next;
};

// Saves of a task that have not answered yet, by task id.
type UnansweredSave = { keys: Set<string>; contested: Set<string> };
const unanswered = new Map<number, UnansweredSave[]>();

// The fields that saves of `taskId` still on their way are carrying.
export const fieldsInFlight = (taskId: number): Set<string> =>
    new Set((unanswered.get(taskId) ?? []).flatMap(({ keys }) => [...keys]));

// Marks `keys` as being saved for `taskId`. The returned function ends that and answers the
// "contested" keys: those another save of the task carried at the same time. The server may
// have stored those two in either order, so neither answer says what it holds now.
export const beginFieldSave = (taskId: number, keys: string[]): (() => Set<string>) => {
    const entry: UnansweredSave = { keys: new Set(keys), contested: new Set() };
    for (const other of unanswered.get(taskId) ?? []) {
        for (const key of keys) {
            if (!other.keys.has(key)) continue;
            other.contested.add(key);
            entry.contested.add(key);
        }
    }
    unanswered.set(taskId, [...(unanswered.get(taskId) ?? []), entry]);
    return () => {
        const left = (unanswered.get(taskId) ?? []).filter((e) => e !== entry);
        if (left.length) unanswered.set(taskId, left);
        else unanswered.delete(taskId);
        return entry.contested;
    };
};

// A record changes as saves answer and values arrive from elsewhere in the app. This keeps
// which read each of those records started from, so a copy reloaded from the server since
// (a record of its own) is told apart. Null: a copy that had no record.
type StoredFields = Record<string, string> | undefined;
const readOfRecord = new WeakMap<Record<string, string>, Record<string, string> | null>();
const readOf = (record: StoredFields): Record<string, string> | null => {
    if (!record) return null;
    const read = readOfRecord.get(record);
    return read === undefined ? record : read;
};
export const sameRead = (a: StoredFields, b: StoredFields): boolean => readOf(a) === readOf(b);

// `record` without `keys`: a field with no record is sent by the next save. Answers `record`
// itself when it holds none of them.
const withoutKeys = (record: StoredFields, keys: Iterable<string>): StoredFields => {
    const held = [...keys].filter((key) => record && key in record);
    if (!record || held.length === 0) return record;
    const next = { ...record };
    for (const key of held) delete next[key];
    readOfRecord.set(next, readOf(record));
    return next;
};

// What a copy's record becomes once a save of `sent` is over. It goes on top of whatever
// record the copy holds by then: another save may have moved it on since this one began.
//   - stored: the sent fields take the server's values, except the contested ones, which are
//     dropped so they are sent again;
//   - no usable answer (`serverTask` undefined and `stored` false): the server may or may not
//     hold the sent values, so they are dropped too.
export const recordAfterSave = (
    record: StoredFields,
    sent: Record<string, unknown>,
    outcome: {
        stored: boolean;
        serverTask?: Record<string, unknown> | null;
        contested: ReadonlySet<string>;
    }
): StoredFields => {
    if (!outcome.stored) return withoutKeys(record, Object.keys(sent));
    const next = storedFieldsAfterSave(record, sent, outcome.serverTask);
    for (const key of outcome.contested) delete next[key];
    // Unchanged (a description autosave): the same object, so nothing re-renders.
    if (
        record &&
        Object.keys(next).length === Object.keys(record).length &&
        Object.keys(next).every((key) => next[key] === record[key])
    ) {
        return record;
    }
    readOfRecord.set(next, readOf(record));
    return next;
};

// For a copy that something else in the app writes values into (a table cell, a board drop, a
// Today action): `after` with no record of the fields that write changed. The record is of
// what was there BEFORE the write, so picking that old value again would look like no change
// and not be sent.
export const withMirroredValues = (before: TaskProps, after: TaskProps): TaskProps => {
    try {
        const was = fingerprint(taskSaveFields(before));
        const is = fingerprint(taskSaveFields(after));
        const changed = Object.keys({ ...was, ...is }).filter((key) => was[key] !== is[key]);
        return { ...after, storedFields: withoutKeys(after.storedFields, changed) };
    } catch {
        // A partial copy that cannot be compared: with no record every field is sent.
        return { ...after, storedFields: undefined };
    }
};

// Whether the server's answer to a save shows another value than this copy for a field the
// save did not send: the copy was older than the stored task, so it must not be cached as the
// task. `serverTask` is the PUT's `task` (the stored row, keyed like the save). A key the
// answer does not carry says nothing.
export const copyIsBehindServer = (
    fields: Record<string, unknown>,
    sent: Record<string, unknown>,
    serverTask: Record<string, unknown> | null | undefined
): boolean => {
    if (!serverTask) return false;
    return Object.keys(fields).some(
        (key) =>
            !(key in sent) &&
            key in serverTask &&
            fingerprintValue(key, serverTask[key]) !== fingerprintValue(key, fields[key])
    );
};
