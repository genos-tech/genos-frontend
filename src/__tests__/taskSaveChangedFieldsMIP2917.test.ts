/**
 * A task save sends only the fields the person changed (MIP-2917).
 *
 * The save used to send every field of the copy it held. A copy older than a change made
 * elsewhere (another tab, an agent, a table edit) put that change back with any edit, the
 * status included. A copy now carries what it was read with (`storedFields`), and the save
 * sends only what differs from that.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendUpdatedSpecificTask } from "../features/tasks/services/sendUpdatedSpecificTask";
import { storedFieldsOf } from "../features/tasks/services/taskSaveFields";
import { updateTaskFromTable } from "../features/tasks/services/updateTaskFromTable";
import { UserProps } from "../types/admin";
import { TaskProps, TaskTableProps } from "../types/tasks";

const put = vi.fn();
const cacheFullTask = vi.fn().mockResolvedValue(undefined);
const invalidateCachedFullTask = vi.fn().mockResolvedValue(undefined);
const addTask = vi.fn().mockResolvedValue(null);
const emitTasksBulkChanged = vi.fn();
const loadSpecificTask = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ put }) }));
vi.mock("../features/tasks/services/loadSpecificTask", () => ({
    loadSpecificTask: (...args: unknown[]) => loadSpecificTask(...args),
}));
vi.mock("../db/services/task-full.service", () => ({
    cacheFullTask: (...args: unknown[]) => cacheFullTask(...args),
    invalidateCachedFullTask: (...args: unknown[]) => invalidateCachedFullTask(...args),
}));
vi.mock("../features/tasks/services/addTask", () => ({
    addTask: (...args: unknown[]) => addTask(...args),
}));
vi.mock("../features/tasks/services/uploadTaskAttachments", () => ({
    uploadTaskAttachments: vi.fn().mockResolvedValue([]),
}));
vi.mock("../features/tasks/services/taskEvents", () => ({
    emitTasksBulkChanged: (...args: unknown[]) => emitTasksBulkChanged(...args),
    emitTaskMetadataSaved: vi.fn(),
}));

const myself = { teamId: "t1", userId: "u1" } as unknown as UserProps;
const user = (userId: string) => ({ userId, userName: userId }) as unknown as UserProps;

// A copy as `loadSpecificTask` hands it out: with the record of what it was read with.
const loaded = (extra: Partial<TaskProps> = {}): TaskProps => {
    const task = {
        id: 42,
        displayId: "KDS-42",
        title: "A task",
        body: [{ type: "paragraph", content: "old words" }],
        project: { projectId: 1, projectName: "Kds", systemUserId: "sys" },
        storedProjectId: 1,
        assignee: user("u1"),
        reporter: user("u1"),
        priority: { priority: "Medium" },
        effortLevel: { level: "Medium" },
        status: { status: "WIP" },
        dueDate: "2026-12-20",
        startDate: "2026-12-01",
        links: [{ id: "l1", url: "https://example.com/a", title: "a" }],
        tags: [{ tagId: 1, tagName: "bug" }],
        milestoneId: 7,
        sprintId: 3,
        parentTaskId: 100,
        customFieldValues: { "5": "one", "6": ["x"] },
        collaborators: [user("u2")],
        attachments: [],
        threadId: null,
        ...extra,
    } as unknown as TaskProps;
    return { ...task, storedFields: storedFieldsOf(task) };
};

const IDENTITY = ["task_id", "team", "project", "base_project", "content"];

const save = async (
    task: TaskProps,
    options: Parameters<typeof sendUpdatedSpecificTask>[6] = {}
) => {
    await sendUpdatedSpecificTask(null, myself, task, true, "tok", undefined, {
        sendContent: false,
        ...options,
    });
    expect(put).toHaveBeenCalledTimes(1);
    return put.mock.calls[0][1] as Record<string, unknown>;
};

// The fields a body carries besides the task's identity and description.
const fieldsOf = (body: Record<string, unknown>) =>
    Object.keys(body)
        .filter((k) => !IDENTITY.includes(k))
        .sort();

// The answer of a PUT that stored `row` (the server's columns).
const answer = (row: Record<string, unknown> = {}) => ({
    data: { task: { ts_updated_at: "2026-12-06T05:00:00Z", ...row } },
});

describe("a save sends only the fields the person changed (MIP-2917)", () => {
    beforeEach(() => {
        put.mockReset();
        put.mockResolvedValue(answer());
        cacheFullTask.mockClear();
        invalidateCachedFullTask.mockClear();
        addTask.mockClear();
        emitTasksBulkChanged.mockClear();
    });

    it("a priority change on an old copy does not send its status back", async () => {
        const copy = loaded();
        // Elsewhere: the task was Closed. The copy still says WIP; the person picks a priority.
        const body = await save({ ...copy, priority: { priority: "High" } } as TaskProps);
        expect(fieldsOf(body)).toEqual(["priority"]);
        expect(body.priority).toBe("High");
        expect("status" in body).toBe(false);
        // The identity a save always needs.
        expect(body).toMatchObject({ task_id: 42, team: "t1", project: 1, base_project: 1 });
    });

    it("a description autosave sends no field at all", async () => {
        const copy = loaded();
        const body = await save(
            { ...copy, body: [{ type: "paragraph", content: "new" }] } as unknown as TaskProps,
            { sendContent: true }
        );
        expect(fieldsOf(body)).toEqual([]);
        expect(body.content).toEqual([{ type: "paragraph", content: "new" }]);
    });

    it.each([
        ["title", { title: "Renamed" }, { title: "Renamed" }],
        ["status", { status: { status: "Closed" } }, { status: "Closed" }],
        ["effort", { effortLevel: { level: "High" } }, { effort_level: "High" }],
        ["assignee", { assignee: user("u3") }, { assignee: "u3" }],
        ["reporter", { reporter: user("u3") }, { reporter: "u3" }],
        ["due date cleared", { dueDate: "" }, { due_date: null }],
        ["due date set", { dueDate: "2026-12-31" }, { due_date: "2026-12-31" }],
        ["start date cleared", { startDate: null }, { start_date: null }],
        ["start date set", { startDate: "2026-12-02" }, { start_date: "2026-12-02" }],
        ["links", { links: [] }, { links: [] }],
        ["tags", { tags: [] }, { tags: [] }],
        ["collaborators", { collaborators: [] }, { collaborators: [] }],
        [
            "custom fields",
            { customFieldValues: { "5": "two", "6": ["x"] } },
            { custom_field_values: { "5": "two", "6": ["x"] } },
        ],
    ])("%s: sends only that field", async (_name, change, expected) => {
        const body = await save({ ...loaded(), ...change } as TaskProps);
        expect(fieldsOf(body)).toEqual(Object.keys(expected).sort());
        expect(body).toMatchObject(expected);
    });

    it("a status pick sends the picked status alone", async () => {
        const body = await save({ ...loaded(), customStatusPick: 9 } as TaskProps);
        expect(fieldsOf(body)).toEqual(["custom_status"]);
        expect(body.custom_status).toBe(9);
    });

    it("a milestone move sends the milestone, parent and sprint together", async () => {
        const body = await save({ ...loaded(), milestoneId: 8, parentTaskId: 200 } as TaskProps);
        expect(fieldsOf(body)).toEqual(["milestone", "parent_task_id", "sprint"]);
        expect(body).toMatchObject({ milestone: 8, parent_task_id: 200, sprint: 3 });
    });

    it("a milestone cleared sends milestone null with the parent", async () => {
        const body = await save({
            ...loaded(),
            milestoneId: null,
            parentTaskId: null,
            sprintId: null,
        } as unknown as TaskProps);
        expect(fieldsOf(body)).toEqual(["milestone", "parent_task_id"]);
        expect(body).toMatchObject({ milestone: null, parent_task_id: null });
    });

    it("an id answered as text is not a change", async () => {
        const body = await save({
            ...loaded(),
            parentTaskId: "100",
            assignee: user("U1"),
        } as unknown as TaskProps);
        expect(fieldsOf(body)).toEqual([]);
    });

    it("a project move sends every field, as before", async () => {
        const body = await save({
            ...loaded(),
            project: { projectId: 2, projectName: "Other", systemUserId: "sys" },
        } as TaskProps);
        expect(body.project).toBe(2);
        expect(body.base_project).toBe(1);
        expect(fieldsOf(body)).toEqual(
            expect.arrayContaining(["status", "title", "priority", "milestone", "tags"])
        );
    });

    it("a copy without a record sends every field, as before", async () => {
        const body = await save({ ...loaded(), storedFields: undefined } as TaskProps);
        expect(fieldsOf(body)).toEqual(
            expect.arrayContaining([
                "assignee",
                "status",
                "title",
                "priority",
                "effort_level",
                "due_date",
                "start_date",
                "links",
                "tags",
                "milestone",
                "sprint",
                "custom_field_values",
                "collaborators",
            ])
        );
    });

    it("reports the record after the save, so the next save does not send the field again", async () => {
        const copy = loaded();
        const onStoredFields = vi.fn();
        const edited = { ...copy, priority: { priority: "High" } } as TaskProps;
        await save(edited, { onStoredFields });
        expect(onStoredFields).toHaveBeenCalledTimes(1);
        const [update, previous] = onStoredFields.mock.calls[0];
        expect(previous).toBe(copy.storedFields);
        const stored = update(previous);

        // The working copy with the new record: another edit sends only its own field.
        put.mockClear();
        const body = await save({
            ...edited,
            storedFields: stored,
            title: "Renamed",
        } as TaskProps);
        expect(fieldsOf(body)).toEqual(["title"]);
    });

    it("caches the saved copy with a record of its own fields", async () => {
        await save({ ...loaded(), priority: { priority: "High" } } as TaskProps);
        expect(cacheFullTask).toHaveBeenCalledTimes(1);
        const cached = cacheFullTask.mock.calls[0][0] as TaskProps;
        expect(cached.storedFields).toEqual(storedFieldsOf(cached));
        expect(addTask).toHaveBeenCalledTimes(1);
        expect(invalidateCachedFullTask).not.toHaveBeenCalled();
    });

    it("an old copy is not cached as the task: the server's other value is kept", async () => {
        put.mockResolvedValue(answer({ status: "Closed", priority: "High" }));
        await save({ ...loaded(), priority: { priority: "High" } } as TaskProps);
        expect(cacheFullTask).not.toHaveBeenCalled();
        expect(addTask).not.toHaveBeenCalled();
        expect(invalidateCachedFullTask).toHaveBeenCalledWith(42);
        expect(emitTasksBulkChanged).toHaveBeenCalledWith(1);
    });

    it("an answer that agrees with the copy caches it as before", async () => {
        put.mockResolvedValue(
            answer({ status: "WIP", priority: "High", parent_task_id: 100, assignee: "U1" })
        );
        await save({ ...loaded(), priority: { priority: "High" } } as TaskProps);
        expect(cacheFullTask).toHaveBeenCalledTimes(1);
        expect(emitTasksBulkChanged).not.toHaveBeenCalled();
    });
});

describe("review follow-ups (MIP-2917)", () => {
    beforeEach(() => {
        put.mockReset();
        put.mockResolvedValue(answer());
        cacheFullTask.mockClear();
        invalidateCachedFullTask.mockClear();
        emitTasksBulkChanged.mockClear();
    });

    it("a stored null answered as [] or {} by the task read is not an old copy", async () => {
        // The task read answers null tags / links / custom fields as [] / {}; the save's answer
        // as null.
        put.mockResolvedValue(
            answer({ tags: null, links: null, custom_field_values: null, collaborators: [] })
        );
        await save({
            ...loaded({ tags: [], links: [], customFieldValues: {}, collaborators: [] }),
            priority: { priority: "High" },
        } as TaskProps);
        expect(invalidateCachedFullTask).not.toHaveBeenCalled();
        expect(cacheFullTask).toHaveBeenCalledTimes(1);
        expect(emitTasksBulkChanged).not.toHaveBeenCalled();
    });

    it("a change back made while the first save is on its way is sent", async () => {
        const copy = loaded();
        let answerFirst: (v: unknown) => void = () => {};
        put.mockImplementationOnce(() => new Promise((r) => (answerFirst = r)));
        const first = sendUpdatedSpecificTask(
            null,
            myself,
            { ...copy, status: { status: "Closed" } } as TaskProps,
            true,
            "tok",
            undefined,
            { sendContent: false }
        );
        await Promise.resolve();
        // Back to WIP (the recorded value) before the first save answered.
        await sendUpdatedSpecificTask(null, myself, copy, true, "tok", undefined, {
            sendContent: false,
        });
        answerFirst(answer());
        await first;
        expect(put.mock.calls[0][1].status).toBe("Closed");
        expect(put.mock.calls[1][1].status).toBe("WIP");
    });

    it("the record after a save takes what the server stored for a sent field", async () => {
        put.mockResolvedValue(answer({ custom_field_values: { "5": "cleaned" } }));
        const onStoredFields = vi.fn();
        const copy = loaded();
        const edited = {
            ...copy,
            customFieldValues: { "5": "dirty", "6": ["x"] },
        } as unknown as TaskProps;
        await save(edited, { onStoredFields });
        const [update, previous] = onStoredFields.mock.calls[0];
        const stored = update(previous);
        // Typing back the value that was sent is a change from what is stored.
        put.mockClear();
        put.mockResolvedValue(answer());
        const body = await save({ ...edited, storedFields: stored } as TaskProps);
        expect(fieldsOf(body)).toEqual(["custom_field_values"]);
    });
});

describe("a table or board edit sends only what the edit changed (MIP-2917)", () => {
    const row = {
        id: "42",
        projectId: 1,
        title: "A task",
        status: "WIP",
        priority: "Medium",
        effortLevel: "Medium",
        dueDate: "2026-12-20",
        parentTaskId: "100",
        milestoneId: 7,
        tags: [{ tagId: 1, tagName: "bug" }],
        assigneeId: "u1",
        customFieldValues: { "5": "one", "6": ["x"] },
    } as unknown as TaskTableProps;

    beforeEach(() => {
        put.mockReset();
        put.mockResolvedValue(answer());
        // The server's copy: Closed, and custom field 6 changed elsewhere.
        loadSpecificTask.mockResolvedValue([
            loaded({
                status: { status: "Closed" },
                customFieldValues: { "5": "one", "6": ["y"] },
            } as unknown as Partial<TaskProps>),
        ]);
    });

    const edit = async (change: Partial<TaskTableProps>) => {
        await updateTaskFromTable({ ...row, ...change }, myself, null, "tok", [user("u3")], row);
        expect(put).toHaveBeenCalledTimes(1);
        return put.mock.calls[0][1] as Record<string, unknown>;
    };

    it("a priority cell on an old row does not send the row's status", async () => {
        const body = await edit({ priority: "High" });
        expect(fieldsOf(body)).toEqual(["priority"]);
    });

    it("a board move sends the status", async () => {
        const body = await edit({ status: "Pending" });
        expect(fieldsOf(body)).toEqual(["status"]);
        expect(body.status).toBe("Pending");
    });

    it("a custom-field cell keeps the field changed elsewhere", async () => {
        const body = await edit({ customFieldValues: { "5": "two", "6": ["x"] } });
        expect(fieldsOf(body)).toEqual(["custom_field_values"]);
        expect(body.custom_field_values).toEqual({ "5": "two", "6": ["y"] });
    });

    it("an assignee cell sends the assignee", async () => {
        const body = await edit({ assigneeId: "u3" });
        expect(fieldsOf(body)).toEqual(["assignee"]);
        expect(body.assignee).toBe("u3");
    });

    it("a drag under another row sends the tree fields", async () => {
        const body = await edit({ parentTaskId: "300", milestoneId: 8 });
        expect(fieldsOf(body)).toEqual(["milestone", "parent_task_id", "sprint"]);
        expect(body).toMatchObject({ parent_task_id: 300, milestone: 8 });
    });

    it("an edited cell goes even when the loaded copy already reads so", async () => {
        // The loaded copy is from before the person's earlier pick was stored.
        const body = await edit({ status: "Closed" });
        expect(fieldsOf(body)).toEqual(["status"]);
        expect(body.status).toBe("Closed");
    });

    it("a cell edit does not borrow the fields another save is carrying", async () => {
        let answerFirst: (v: unknown) => void = () => {};
        put.mockImplementationOnce(() => new Promise((r) => (answerFirst = r)));
        const first = sendUpdatedSpecificTask(
            null,
            myself,
            { ...loaded(), status: { status: "Closed" } } as TaskProps,
            true,
            "tok",
            undefined,
            { sendContent: false }
        );
        await Promise.resolve();
        await updateTaskFromTable({ ...row, priority: "High" }, myself, null, "tok", [], row);
        expect(fieldsOf(put.mock.calls[1][1])).toEqual(["priority"]);
        answerFirst(answer());
        await first;
    });

    it("without the previous row the row's values go, as before", async () => {
        await updateTaskFromTable({ ...row, priority: "High" }, myself, null, "tok", []);
        const body = put.mock.calls[0][1] as Record<string, unknown>;
        expect(body.status).toBe("WIP");
        expect(body.priority).toBe("High");
    });
});
