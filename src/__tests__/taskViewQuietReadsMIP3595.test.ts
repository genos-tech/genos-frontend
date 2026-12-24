/**
 * MIP-3595: the reads a task view makes about its project say nothing in the error toast when the
 * server answers that this person has nothing to read there (403, or 404 as if it did not exist).
 * Any other failure is still reported, and so is a 403 or 404 on every other request.
 *
 * The real axios instance and interceptor run; only the transport is a stand-in.
 */

import axios, { AxiosError, type AxiosAdapter } from "axios";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { loadProjectTags } from "../features/tasks/services/loadProjectTags";
import { loadSpecificChildTasks } from "../features/tasks/services/loadSpecificChildTasks";
import { loadProjectCustomFields } from "../features/tasks/services/projectCustomFields";
import { loadProjectSavedFilters } from "../features/tasks/services/projectSavedFilters";
import { loadProjectTaskFieldRules } from "../features/tasks/services/projectTaskFieldRules";
import { recordTaskOpen } from "../features/tasks/services/recentTasks";
import { loadProjectMilestones } from "../features/tasks/sprint-milestone/services/loadProjectMilestones";
import { loadProjectSprints } from "../features/tasks/sprint-milestone/services/loadProjectSprints";
import { loadSprintConfig } from "../features/tasks/sprint-milestone/services/loadSprintConfig";
import { authApi } from "../services/api";
import { emitRequestError } from "../services/requestErrorNotifier";
import type { UserProps } from "../types/admin";

vi.mock("../services/requestErrorNotifier", () => ({ emitRequestError: vi.fn() }));

const myself = { userId: "u-1", teamId: "team-1" } as UserProps;

let status = 200;
const asked: string[] = [];
const adapter: AxiosAdapter = async (config) => {
    asked.push(String(config.url));
    throw new AxiosError("failed", "ERR_BAD_REQUEST", config, null, {
        config,
        data: {},
        headers: {},
        status,
        statusText: String(status),
    });
};
const realAdapter = axios.defaults.adapter;

const READS: [string, (projectId: number) => Promise<unknown>][] = [
    ["custom fields", (p) => loadProjectCustomFields(p, "token")],
    ["task field rules", (p) => loadProjectTaskFieldRules(myself, p, "token")],
    ["saved filters", (p) => loadProjectSavedFilters("team-1", p, "token")],
    ["tags", (p) => loadProjectTags(myself, p, "token")],
    ["sprints", (p) => loadProjectSprints(p, "token")],
    ["sprint settings", (p) => loadSprintConfig(p, "token")],
    ["milestones", (p) => loadProjectMilestones(p, "token")],
    // The task id keeps each case out of the other's cache entry.
    ["sub tasks", (p) => loadSpecificChildTasks(myself, p, p * 10, "token")],
    ["the recent-task record", (p) => recordTaskOpen(p, "token")],
];

describe("the task view's project reads", () => {
    beforeAll(() => {
        axios.defaults.adapter = adapter;
        vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterAll(() => {
        axios.defaults.adapter = realAdapter;
        vi.restoreAllMocks();
    });
    beforeEach(() => {
        asked.length = 0;
        vi.mocked(emitRequestError).mockClear();
    });

    describe.each(READS)("%s", (_name, read) => {
        it.each([403, 404])("raises no toast on a %i", async (answer) => {
            status = answer;
            await read(answer);
            expect(asked).toHaveLength(1);
            expect(emitRequestError).not.toHaveBeenCalled();
        });

        it("still reports a server error", async () => {
            status = 500;
            await read(500);
            expect(emitRequestError).toHaveBeenCalledWith("serverError");
        });
    });

    it.each([
        [403, "permissionDenied"],
        [404, "requestFailed"],
    ])("keeps the toast of a %i on any other request", async (answer, kind) => {
        status = answer;
        await expect(authApi("token")?.get("/project/projects/")).rejects.toThrow();
        expect(emitRequestError).toHaveBeenCalledWith(kind);
    });
});
