// The one route of a task's repeat (MIP-4106): `/api/v2/task/<id>/repeat/`. Every method answers
// with the repeat as it is afterwards. The panel words each refusal itself, by `code`, in the
// person's language, so the global error toast stays off.

import { cacheFullTask, getCachedFullTask } from "../../../db/services/task-full.service";
import { authApi } from "../../../services/api";
import type { RepeatRule, TaskRepeatProps } from "../../../types/tasks";
import { emitTasksBulkChanged } from "../services/taskEvents";
import { forgetInFlightTask } from "../services/taskLoadInFlight";

export type RepeatAnswer = { repeat: TaskRepeatProps | null; planAllows: boolean };

export type RepeatRefusal =
    | "plan_required"
    | "not_on_project"
    | "too_many_repeats"
    | "too_many_open"
    | "archived"
    | "no_repeat"
    | "no_access"
    | "failed";

export type RepeatResult = ({ ok: true } & RepeatAnswer) | { ok: false; reason: RepeatRefusal };

const NAMED: readonly RepeatRefusal[] = [
    "plan_required",
    "not_on_project",
    "too_many_repeats",
    "too_many_open",
    "archived",
    "no_repeat",
];

const refusalOf = (error: unknown): RepeatRefusal => {
    const res = (error as { response?: { status?: number; data?: { code?: unknown } } })?.response;
    const named = NAMED.find((code) => code === res?.data?.code);
    if (named) return named;
    // View only, or the task is not there for this person any more.
    return res?.status === 403 || res?.status === 404 ? "no_access" : "failed";
};

type Call =
    | { method: "get" | "delete" }
    | { method: "put"; data: Partial<RepeatRule> }
    | { method: "patch"; data: { paused: boolean } };

const send = async (token: string | null, taskId: number, call: Call): Promise<RepeatResult> => {
    const api = authApi(token);
    if (!api) return { ok: false, reason: "failed" };
    try {
        const { data } = await api.request<Partial<RepeatAnswer>>({
            url: `/task/${taskId}/repeat/`,
            ...call,
            suppressErrorToast: true,
        });
        return { ok: true, repeat: data.repeat ?? null, planAllows: data.planAllows !== false };
    } catch (error) {
        return { ok: false, reason: refusalOf(error) };
    }
};

/** After a change: the copy of the task on this device, and the lists, which show the mark on
 *  every task of the repeat. */
const settle = async (taskId: number, projectId: number, result: RepeatResult) => {
    if (!result.ok) return result;
    forgetInFlightTask(taskId);
    const cached = await getCachedFullTask(taskId).catch(() => null);
    if (cached) await cacheFullTask({ ...cached, repeat: result.repeat }).catch(() => undefined);
    emitTasksBulkChanged(projectId);
    return result;
};

export const readRepeat = (token: string | null, taskId: number) =>
    send(token, taskId, { method: "get" });

/** Only what the frequency uses: the server refuses the rest. */
export const ruleBody = (rule: RepeatRule): Partial<RepeatRule> => ({
    frequency: rule.frequency,
    ...(rule.frequency === "weekly" ? { weekdays: rule.weekdays } : {}),
    ...(rule.frequency === "monthly" ? { monthDay: rule.monthDay } : {}),
    ...(rule.frequency === "weekly" || rule.frequency === "monthly"
        ? { daysBefore: rule.daysBefore }
        : {}),
});

export const saveRepeat = async (
    token: string | null,
    taskId: number,
    projectId: number,
    rule: RepeatRule
) => settle(taskId, projectId, await send(token, taskId, { method: "put", data: ruleBody(rule) }));

export const pauseRepeat = async (
    token: string | null,
    taskId: number,
    projectId: number,
    paused: boolean
) => settle(taskId, projectId, await send(token, taskId, { method: "patch", data: { paused } }));

export const stopRepeat = async (token: string | null, taskId: number, projectId: number) =>
    settle(taskId, projectId, await send(token, taskId, { method: "delete" }));
