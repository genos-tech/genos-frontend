/** A milestone counts toward the monthly task limit (MIP-4131): at the limit it says what a task says. */
import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createMilestone } from "../features/tasks/sprint-milestone/services/createMilestone";
import { fmt } from "../i18n";
import { getFullMessages as getMessages } from "../i18n/locales/en/full";
import { subscribeRequestErrors } from "../services/requestErrorNotifier";

const adapter = vi.fn();
let originalAdapter: typeof axios.defaults.adapter;
let bus: Array<[string, string | undefined]> = [];
let unsubscribe: () => void = () => {};

beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    originalAdapter = axios.defaults.adapter;
    axios.defaults.adapter = adapter;
    adapter.mockReset();
    bus = [];
    unsubscribe = subscribeRequestErrors(((kind: string, text?: string) =>
        bus.push([kind, text])) as never);
});
afterEach(() => {
    unsubscribe();
    axios.defaults.adapter = originalAdapter;
    vi.restoreAllMocks();
});

const refuse = (data: unknown) =>
    adapter.mockImplementation(async (config: InternalAxiosRequestConfig) => {
        throw new AxiosError("failed", "ERR_BAD_REQUEST", config, null, {
            data,
            status: 429,
            statusText: "",
            headers: {},
            config,
        });
    });

describe("a milestone at the monthly task limit", () => {
    it("shows the task's limit message and names the form's empty task", async () => {
        refuse({ error: "…", limit_reached: true, used: 10, limit: 10, category: "task_create" });
        const res = await createMilestone({ projectId: 1, title: "M", draftTaskId: 501 }, "tok");
        expect(res).toBeUndefined();
        expect(bus[bus.length - 1]).toEqual([
            "serverMessage",
            fmt(getMessages().tasks.errors.taskLimitReached, { used: "10", limit: "10" }),
        ]);
        expect(JSON.parse(adapter.mock.calls[0][0].data)).toMatchObject({ draft_task_id: 501 });
    });
});
