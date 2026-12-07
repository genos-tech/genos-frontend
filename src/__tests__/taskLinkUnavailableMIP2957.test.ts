/**
 * MIP-2957: a task link the person cannot open ends in a clear panel, not "Loading task…".
 *
 * Request level: the service leaves WHY the load failed (refused vs failed), the generic toast is
 * off for the request, and only a real server error toasts. Pure level: the pane state turns
 * "failed" when nothing else is on screen, and the variant never confirms that a task exists.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadSpecificTask } from "../features/tasks/services/loadSpecificTask";
import { getTaskLoadFailure } from "../features/tasks/services/taskLoadFailure";
import { taskLinkUnavailableVariant } from "../features/tasks/utils/taskLinkUnavailable";
import { getTaskPreviewPaneState } from "../features/tasks/utils/taskPreviewPaneState";
import { UserProps } from "../types/admin";

const getCachedFullTask = vi.fn();
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: (...args: unknown[]) => getCachedFullTask(...args),
    cacheFullTask: vi.fn().mockResolvedValue(undefined),
    invalidateCachedFullTask: vi.fn().mockResolvedValue(undefined),
}));

const apiGet = vi.fn();
vi.mock("../services/api", () => ({
    authApi: () => ({ get: (...args: unknown[]) => apiGet(...args) }),
}));

const emitRequestError = vi.fn();
vi.mock("../services/requestErrorNotifier", () => ({
    emitRequestError: (...args: unknown[]) => emitRequestError(...args),
}));

const me = { userId: "u1", teamId: "t1" } as UserProps;

const httpError = (status: number) =>
    Object.assign(new Error(`HTTP ${status}`), { isAxiosError: true, response: { status } });

beforeEach(() => {
    vi.clearAllMocks();
    getCachedFullTask.mockResolvedValue(null);
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("loadSpecificTask: why a load failed", () => {
    it.each([403, 404])("a %i is 'refused', asks for no toast and shows none", async (status) => {
        apiGet.mockRejectedValue(httpError(status));
        expect(await loadSpecificTask(me, 10, 100 + status, "tok")).toEqual([]);
        expect(getTaskLoadFailure(100 + status)).toBe("refused");
        expect(apiGet.mock.calls[0][1]).toEqual({ suppressErrorToast: true });
        expect(emitRequestError).not.toHaveBeenCalled();
    });

    it("a network error is 'failed' and leaves the offline banner to speak", async () => {
        apiGet.mockRejectedValue(
            Object.assign(new Error("Network Error"), { isAxiosError: true })
        );
        expect(await loadSpecificTask(me, 10, 201, "tok")).toEqual([]);
        expect(getTaskLoadFailure(201)).toBe("failed");
        expect(emitRequestError).not.toHaveBeenCalled();
    });

    it("a 500 is 'failed' and keeps its server-error toast", async () => {
        apiGet.mockRejectedValue(httpError(500));
        await loadSpecificTask(me, 10, 202, "tok");
        expect(getTaskLoadFailure(202)).toBe("failed");
        expect(emitRequestError).toHaveBeenCalledWith("serverError");
    });

    it("a later success clears the reason", async () => {
        apiGet.mockRejectedValueOnce(httpError(403));
        await loadSpecificTask(me, 10, 203, "tok");
        expect(getTaskLoadFailure(203)).toBe("refused");
        apiGet.mockResolvedValueOnce({ data: [{ id: 203, project: { projectId: 10 } }] });
        await loadSpecificTask(me, 10, 203, "tok", { forceRefresh: true });
        expect(getTaskLoadFailure(203)).toBe("failed"); // nothing recorded: the default
    });

    it("sends no request for a task id that is null or not a number", async () => {
        expect(await loadSpecificTask(me, 1, null as unknown as number, "tok")).toEqual([]);
        expect(await loadSpecificTask(me, 1, Number.NaN, "tok")).toEqual([]);
        expect(apiGet).not.toHaveBeenCalled();
    });
});

describe("pane state: 'failed'", () => {
    const base = { guard: true, releaseOnLoadFailure: true };

    it("is 'failed' when the requested task did not load and nothing is on screen", () => {
        expect(
            getTaskPreviewPaneState({
                ...base,
                workingCopyId: undefined,
                requestedId: 7,
                loadFailedTaskId: 7,
            })
        ).toBe("failed");
    });

    it("stays 'loading' while the load runs, and 'content' when a task is on screen", () => {
        expect(
            getTaskPreviewPaneState({
                ...base,
                workingCopyId: undefined,
                requestedId: 7,
                loadFailedTaskId: null,
            })
        ).toBe("loading");
        expect(
            getTaskPreviewPaneState({
                ...base,
                workingCopyId: 3,
                requestedId: 7,
                loadFailedTaskId: 7,
            })
        ).toBe("content");
    });

    it("a host that does not release (chat) never shows it", () => {
        expect(
            getTaskPreviewPaneState({
                guard: true,
                releaseOnLoadFailure: false,
                workingCopyId: undefined,
                requestedId: 7,
                loadFailedTaskId: 7,
            })
        ).toBe("loading");
    });
});

describe("taskLinkUnavailableVariant", () => {
    const projects = [
        { projectId: 1, isPrivate: false, isJoined: false },
        { projectId: 2, isPrivate: true, isJoined: false },
        { projectId: 3, isPrivate: false, isHidden: true, isJoined: false },
        { projectId: 4, isPrivate: false, isJoined: true },
    ];

    it("public project, not a member: Join", () => {
        expect(taskLinkUnavailableVariant("refused", 1, projects)).toBe("notMember");
    });
    it("private project, not a member: no access", () => {
        expect(taskLinkUnavailableVariant("refused", 2, projects)).toBe("noAccess");
    });
    it("hidden project, unknown project, or a member's missing task: not found", () => {
        expect(taskLinkUnavailableVariant("refused", 3, projects)).toBe("notFound");
        expect(taskLinkUnavailableVariant("refused", 99, projects)).toBe("notFound");
        expect(taskLinkUnavailableVariant("refused", 4, projects)).toBe("notFound");
    });
    it("a failed request is 'loadFailed' whatever the project is", () => {
        expect(taskLinkUnavailableVariant("failed", 1, projects)).toBe("loadFailed");
    });
});
