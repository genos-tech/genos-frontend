/**
 * Transient request-error toast bus.
 *
 * A tiny non-React pub/sub so the axios interceptor (`services/api.ts`) and
 * the v3 socket user-action call sites can surface a one-off "that request
 * failed" toast without each call site owning snackbar state.
 *
 * Distinct from the *persistent* connection banners in
 * `ConnectionStatusSnackbar` (driven by `registerApiHealthListener` and the
 * WS-connected poll): those mean "the server / socket is unreachable" and
 * stay up for the duration of the outage. This bus is for a single failed
 * request while the app is otherwise online — a Django 5xx/4xx response, or
 * a rejected v3 socket emit.
 *
 * The host (`RequestErrorSnackbar`) subscribes and maps each kind to a
 * localized `t.app.snackbar.*` string, so this module stays free of React
 * and i18n.
 */

import type { UploadRoomKind } from "./uploadRoom";

export type RequestErrorKind =
    | "serverError" // API 5xx
    | "permissionDenied" // API 403
    | "requestFailed" // API other 4xx
    | "limitReached" // API 429/413 with limit_reached — plan quota / file-size cap
    | UploadRoomKind // an upload with no room for it: the person's storage or the disk (MIP-4075)
    | "archived" // API 409 code "archived": a write to an archived project or group chat (MIP-1693)
    | "actionFailed" // v3 socket user-action emit failed (reaction / edit)
    | "messageSendFailed" // chat message send failed (the composer)
    | "noteNotSaved" // a note save the server refused: the text is not stored (MIP-2463)
    | "changeNotSaved" // an inline task edit stored nothing and was put back (MIP-2582)
    | "serverMessage"; // the server's own sentence, carried as `text` (a refused task save)

/**
 * The kinds whose wording is a translated `t.app.snackbar.*` string. Every
 * kind but `serverMessage`, which carries its own text and has no catalog
 * entry.
 */
export type TranslatedRequestErrorKind = Exclude<RequestErrorKind, "serverMessage">;

type RequestErrorListener = (kind: RequestErrorKind, text?: string) => void;

const listeners = new Set<RequestErrorListener>();

// Collapse a burst of identical failures — e.g. a boot that fires five
// requests which all 500 — into one toast per kind. Without this the host
// would surface five identical messages back-to-back.
//
// The key is the kind PLUS the text when there is one: two different
// refusals ("assignee is not on the project", "custom field 7 must be a
// number") are two different things to read, so the second must not be
// swallowed just because the first fired a moment ago.
const DEDUP_WINDOW_MS = 4000;
const lastEmittedAt = new Map<string, number>();

export const subscribeRequestErrors = (listener: RequestErrorListener): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const emitRequestError = (kind: RequestErrorKind, text?: string): void => {
    const now = Date.now();
    const key = text === undefined ? kind : `${kind}\u0000${text}`;
    const last = lastEmittedAt.get(key);
    if (last !== undefined && now - last < DEDUP_WINDOW_MS) return;
    lastEmittedAt.set(key, now);
    for (const listener of listeners) {
        try {
            if (text === undefined) listener(kind);
            else listener(kind, text);
        } catch {
            /* a listener threw — non-fatal; keep notifying the rest */
        }
    }
};

/**
 * Surface a failed v3 socket *user action* (reaction / edit) as a toast.
 *
 * Connection loss is already shown by the persistent "WS lost" banner, so a
 * `DISCONNECTED` ChannelServiceError is skipped to avoid double-notifying;
 * server rejections (ack `ok:false`) and ack timeouts surface as
 * `actionFailed`. Duck-typed on `.code` so this module doesn't import the
 * channel layer.
 */
export const notifyActionError = (err: unknown): void => {
    if ((err as { code?: string } | null)?.code === "DISCONNECTED") return;
    emitRequestError("actionFailed");
};
