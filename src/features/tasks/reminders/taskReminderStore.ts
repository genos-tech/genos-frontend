/**
 * The signed-in member's pending task and milestone reminders (MIP-3058).
 *
 * Read lazily, once, when the first task header mounts: no request at app start. A milestone is
 * its backing task, so everything is keyed by task id. Set and cancel THROW, so the dialog can
 * say the reminder was not saved.
 */
import { authApi } from "../../../services/api";
import { reminderSweepDelayMs } from "../../chat/utils/reminderSweep";
import { requestInboxResync } from "../../inbox/inboxResyncEvent";

type PendingTaskReminder = { taskId: number; remindAt: string };

let owner: string | null = null;
let pending: ReadonlyMap<number, string> = new Map();
let timer: ReturnType<typeof setTimeout> | null = null;
// Bumped by every local change, so a list read that started before it cannot undo it.
let version = 0;
const listeners = new Set<() => void>();

export const subscribeTaskReminders = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const taskReminderAt = (taskId: number | null): string | null =>
    (taskId != null && pending.get(taskId)) || null;

const publish = (next: ReadonlyMap<number, string>, accessToken: string) => {
    pending = next;
    version += 1;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const delay = reminderSweepDelayMs(next.values());
    if (delay !== null) {
        timer = setTimeout(() => {
            timer = null;
            void load(accessToken);
            requestInboxResync("reminder-sweep");
        }, delay);
        // Node only (tests): a pending timer must not hold the process open.
        (timer as unknown as { unref?: () => void }).unref?.();
    }
    for (const listener of listeners) listener();
};

const load = async (accessToken: string) => {
    const asked = version;
    const forOwner = owner;
    try {
        const api = authApi(accessToken);
        if (!api) return;
        const res = await api.get("/task/reminders/");
        if (forOwner !== owner) return;
        if (asked !== version) return void load(accessToken);
        const rows = (res.data?.reminders ?? []) as PendingTaskReminder[];
        publish(new Map(rows.map((r) => [r.taskId, r.remindAt])), accessToken);
    } catch (error) {
        // The header stays without its chip; the next header to mount asks again.
        console.error("loadTaskReminders failed:", error);
        if (forOwner === owner) owner = null;
    }
};

/** Read the list once per signed-in member. */
export const ensureTaskReminders = (userId: string, accessToken: string) => {
    if (owner === userId) return;
    owner = userId;
    publish(new Map(), accessToken);
    void load(accessToken);
};

export const setTaskReminder = async (accessToken: string, taskId: number, at: Date) => {
    const api = authApi(accessToken);
    if (!api) throw new Error("setTaskReminder: not authenticated");
    const res = await api.post(`/task/${taskId}/reminder/`, { remindAt: at.toISOString() });
    const { remindAt } = res.data.reminder as PendingTaskReminder;
    publish(new Map(pending).set(taskId, remindAt), accessToken);
};

export const cancelTaskReminder = async (accessToken: string, taskId: number) => {
    const api = authApi(accessToken);
    if (!api) throw new Error("cancelTaskReminder: not authenticated");
    await api.delete(`/task/${taskId}/reminder/`);
    const next = new Map(pending);
    next.delete(taskId);
    publish(next, accessToken);
};

/** Tests only. */
export const resetTaskReminders = () => {
    owner = null;
    pending = new Map();
    if (timer !== null) clearTimeout(timer);
    timer = null;
};
