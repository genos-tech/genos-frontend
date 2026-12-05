/**
 * MIP-2806: opening a task recorded "Description edited", and a status change could put an older
 * copy of the description over a newer one. A save the person did not edit the body for must not
 * carry it, and what the shared document sends in is not their edit.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { isFromElsewhere } from "../components/editors/sub/remoteChange";
import { cacheFullTask } from "../db/services/task-full.service";
import { sendUpdatedSpecificTask } from "../features/tasks/services/sendUpdatedSpecificTask";
import { UserProps } from "../types/admin";
import { TaskProps } from "../types/tasks";

const put = vi.fn();
vi.mock("../services/api", () => ({ authApi: () => ({ put }) }));
vi.mock("../db/services/task-full.service", () => ({
    cacheFullTask: vi.fn().mockResolvedValue(undefined),
    invalidateCachedFullTask: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../features/tasks/services/addTask", () => ({
    addTask: vi.fn().mockResolvedValue(null),
}));
vi.mock("../features/tasks/services/uploadTaskAttachments", () => ({
    uploadTaskAttachments: vi.fn().mockResolvedValue([]),
}));
vi.mock("../features/tasks/services/taskEvents", () => ({
    emitTasksBulkChanged: vi.fn(),
}));
vi.mock("../services/channel/channelService", () => ({
    channelService: { updateTaskCard: vi.fn().mockResolvedValue(undefined) },
}));

const myself = { teamId: "t1", userId: "u1" } as unknown as UserProps;
const user = (userId: string) => ({ userId, userName: userId }) as unknown as UserProps;

const makeTask = (extra: Partial<TaskProps> = {}): TaskProps =>
    ({
        id: 42,
        displayId: "KDS-42",
        title: "A task",
        body: [],
        project: { projectId: 1, projectName: "Kds", systemUserId: "sys" },
        assignee: user("u1"),
        reporter: user("u1"),
        priority: { priority: "Medium" },
        effortLevel: { level: "Medium" },
        status: { status: "Open" },
        dueDate: "",
        links: [],
        tags: [],
        attachments: [],
        parentTaskId: null,
        threadId: null,
        ...extra,
    }) as unknown as TaskProps;

const old = [{ type: "paragraph", content: "old copy" }];
const stored = [{ type: "paragraph", content: "newer, stored" }];

describe("a save that does not change the description", () => {
    beforeEach(() => {
        put.mockReset();
        put.mockResolvedValue({ data: { task: { ts_updated_at: "now", content: stored } } });
        vi.mocked(cacheFullTask).mockClear();
    });

    const save = (sendContent: boolean) =>
        sendUpdatedSpecificTask(
            null,
            myself,
            makeTask({ body: old } as unknown as Partial<TaskProps>),
            true,
            "tok",
            undefined,
            { sendContent }
        );

    it("sends no content and caches the stored body, not this copy's", async () => {
        await save(false);
        expect(put.mock.calls[0][1].content).toBeNull();
        expect(vi.mocked(cacheFullTask).mock.calls[0][0].body).toEqual(stored);
    });

    it("still sends the body the person changed", async () => {
        await save(true);
        expect(put.mock.calls[0][1].content).toEqual(old);
    });
});

describe("isFromElsewhere", () => {
    const change = (type: string) => ({ source: { type } });

    it("is true only when every changed block came from the shared document", () => {
        expect(isFromElsewhere([change("yjs-remote")])).toBe(true);
        expect(isFromElsewhere([change("yjs-remote"), change("local")])).toBe(false);
        expect(isFromElsewhere([change("undo-redo")])).toBe(false);
        expect(isFromElsewhere([])).toBe(false);
    });
});
