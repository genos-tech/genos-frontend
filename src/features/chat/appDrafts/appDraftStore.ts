/**
 * Drafts a connected app left for the signed-in person (MIP-3521).
 *
 * One list for the whole app, read by the strip above each composer and by the chat list rows.
 * Nothing is asked of the server unless its runtime config says `chat_drafts`; then the list is
 * read when a composer opens and when the window gets focus.
 *
 * A draft stays on the server until it is discarded, or until the message it was put into has
 * been sent. "Used" (its text is in the box) is remembered on this device, because the box keeps
 * typed text across a reload too.
 */
import { useSyncExternalStore } from "react";

import { channelService } from "../../../services/channel/channelService";
import { emitRequestError } from "../../../services/requestErrorNotifier";
import { runtimeConfigService } from "../../../services/runtimeConfig/runtimeConfigService";

export interface AppDraftRow {
    id: string;
    channel_id: string;
    thread_root_id: string | null;
    body: unknown[];
    body_text: string;
    app: string;
    updated_at: string;
    expires_at: string;
}

const USED_KEY = "appDraftsUsed";

export const appDraftKey = (channelId: string, threadRootId?: string | null) =>
    `${channelId}:${threadRootId ?? ""}`;

let drafts = new Map<string, AppDraftRow>();
/** Draft ids discarded or sent here: a list read before the erase must not bring them back. */
const gone = new Set<string>();
/** Draft ids whose message is on its way to the server. */
const sending = new Set<string>();
let inflight: Promise<void> | null = null;
let generation = 0;
let started = false;
let wasOn = false;
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((fn) => fn());

const isOn = () => runtimeConfigService.getSnapshot().config.chat_drafts === true;

const readUsed = (): Record<string, string> => {
    try {
        return JSON.parse(localStorage.getItem(USED_KEY) || "{}") ?? {};
    } catch {
        return {};
    }
};

const writeUsed = (next: Record<string, string>) => {
    try {
        if (Object.keys(next).length) localStorage.setItem(USED_KEY, JSON.stringify(next));
        else localStorage.removeItem(USED_KEY);
    } catch {
        /* storage full or blocked: the strip only shows again */
    }
};

export const refreshAppDrafts = (): Promise<void> => {
    if (!isOn()) return Promise.resolve();
    if (inflight) return inflight;
    const asked = generation;
    inflight = (async () => {
        try {
            const rows = await channelService.listChatDrafts();
            // Signed out or switched off while it was on the way.
            if (asked !== generation) return;
            const previous = drafts;
            drafts = new Map();
            for (const row of rows) {
                if (gone.has(row.id)) continue;
                const key = appDraftKey(row.channel_id, row.thread_root_id);
                const known = previous.get(key);
                // The same object when nothing changed, so nothing re-renders.
                drafts.set(key, known?.id === row.id ? known : row);
            }
            notify();
        } catch {
            /* quiet: the next open or focus asks again */
        } finally {
            if (asked === generation) inflight = null;
        }
    })();
    return inflight;
};

const onConfig = () => {
    const on = isOn();
    if (on === wasOn) return;
    wasOn = on;
    if (on) {
        void refreshAppDrafts();
        return;
    }
    generation += 1;
    inflight = null;
    drafts = new Map();
    notify();
};

const onFocus = () => {
    if (document.visibilityState !== "hidden") void refreshAppDrafts();
};

const start = () => {
    if (started) return;
    started = true;
    runtimeConfigService.subscribe(onConfig);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    onConfig();
};

export const subscribeAppDrafts = (fn: () => void) => {
    listeners.add(fn);
    start();
    return () => {
        listeners.delete(fn);
    };
};

export const getAppDraft = (key: string): AppDraftRow | undefined => {
    const draft = drafts.get(key);
    return draft && !sending.has(draft.id) ? draft : undefined;
};

export const useAppDraft = (key: string) =>
    useSyncExternalStore(subscribeAppDrafts, () => getAppDraft(key));

export const isAppDraftUsed = (key: string): boolean => {
    const draft = drafts.get(key);
    return !!draft && readUsed()[key] === draft.id;
};

export const useAppDraftUsed = (key: string) =>
    useSyncExternalStore(subscribeAppDrafts, () => isAppDraftUsed(key));

export const markAppDraftUsed = (key: string, id: string) => {
    writeUsed({ ...readUsed(), [key]: id });
    notify();
};

/** The box was emptied without sending: offer the draft again. */
export const releaseAppDraft = (key: string) => {
    const used = readUsed();
    if (!(key in used)) return;
    delete used[key];
    writeUsed(used);
    notify();
};

const forgetOne = (draft: AppDraftRow) => {
    const key = appDraftKey(draft.channel_id, draft.thread_root_id);
    gone.add(draft.id);
    if (drafts.get(key)?.id === draft.id) drafts.delete(key);
    releaseAppDraft(key);
    notify();
};

export const discardAppDraft = async (draft: AppDraftRow): Promise<void> => {
    forgetOne(draft);
    try {
        await channelService.discardChatDraft(draft.id);
    } catch (e) {
        console.error("[appDrafts] discard failed:", e);
        emitRequestError("requestFailed");
        gone.delete(draft.id);
        void refreshAppDrafts();
    }
};

/**
 * Run a composer's send. If the box holds this key's draft, `send` is given its id to put in the
 * message's metadata (the server then decides the AI mark), and the draft is erased once the
 * message is sent and offered again if it is not. Without one this is `send()` and nothing else.
 */
export const sendWithAppDraft = async <T>(
    key: string,
    send: (draftId?: string) => Promise<T>
): Promise<T> => {
    const draft = drafts.get(key);
    if (!draft || !isAppDraftUsed(key)) return send();
    // Taken before the composer's emptied box can offer it again.
    sending.add(draft.id);
    notify();
    let sent = false;
    try {
        const result = await send(draft.id);
        sent = result !== false;
        return result;
    } finally {
        sending.delete(draft.id);
        if (sent) void discardAppDraft(draft);
        else markAppDraftUsed(key, draft.id);
    }
};

/** Sign-out: nothing of this person's stays behind. */
export const forgetAppDrafts = () => {
    generation += 1;
    inflight = null;
    drafts = new Map();
    gone.clear();
    sending.clear();
    wasOn = false;
    writeUsed({});
    notify();
};
