import axios, { AxiosError, AxiosInstance } from "axios";

import { askForAiConsent, isAiConsentRefusal } from "../features/webPart/aiConsent";
import { getMessages } from "../i18n/getMessages";
import { notifyNonMemberMentions } from "./nonMemberMentionBus";
import { emitRequestError } from "./requestErrorNotifier";
import { uploadRoomKind } from "./uploadRoom";

// Per-request opt-out for the global error toast. Callers that render their
// own error UI from the failure (inline form validation off a 400 body, a
// deliberate 404 probe) set this in the request config; the response
// interceptor reads it off `error.config` and stays silent.
declare module "axios" {
    export interface AxiosRequestConfig {
        suppressErrorToast?: boolean;
        /** Statuses this request handles as "nothing to read here": no error toast for them. */
        quietStatuses?: readonly number[];
    }
}

/**
 * Why the API looks unreachable.
 *
 * A rejection with no `response` carries no status to classify it by, so
 * the banner used to say "unreachable" for all of them — which reads the
 * same whether the laptop lost wifi, the request was sent and never
 * answered, or the connection was refused outright. Those point the
 * person reading the banner at different things.
 */
export type ApiDownReason = "offline" | "timeout" | "unreachable";

const classifyUnreachable = (error: AxiosError): ApiDownReason => {
    // The browser's own verdict, and the one to defer to when it's
    // available: if the device says it has no network at all, the server
    // isn't the story and telling the user to wait for it would be wrong.
    if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
    // `ECONNABORTED` is axios's own `timeout` option firing; `ETIMEDOUT`
    // comes from the platform socket. Both mean the request went out and
    // nothing came back, which is a different failure from being refused.
    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") return "timeout";
    return "unreachable";
};

type ApiHealthListener = (isDown: boolean, reason?: ApiDownReason) => void;

let _onApiHealthChange: ApiHealthListener | null = null;

export const registerApiHealthListener = (listener: ApiHealthListener) => {
    _onApiHealthChange = listener;
};

export const unregisterApiHealthListener = () => {
    _onApiHealthChange = null;
};

const _awaitingAnswer = new Set<() => void>();

/**
 * Run `run` once, when the API is worth trying again: the next time any request of the app is
 * answered, or the browser says it is back online (MIP-3660).
 */
export const whenApiAnswers = (run: () => void): void => {
    const once = () => {
        if (!_awaitingAnswer.delete(once)) return;
        window.removeEventListener("online", once);
        run();
    };
    _awaitingAnswer.add(once);
    window.addEventListener("online", once);
};

/** Drop what waits for the API: after a sign-out it is the last person's. */
export const forgetApiWaiting = (): void => {
    _awaitingAnswer.forEach((once) => window.removeEventListener("online", once));
    _awaitingAnswer.clear();
};

/**
 * Only two toasts, for an instance that keeps its own error handling (the v3 channel service): a
 * 409 with `code: "archived"` shows the archived sentence (MIP-1933), and an upload with no room
 * for it says why (MIP-4075). Every other error passes through untouched.
 */
export const attachRefusalToasts = (instance: AxiosInstance): AxiosInstance => {
    // Optional chain: a test double for the instance may have no interceptor registry.
    instance.interceptors?.response?.use(undefined, (error) => {
        if (!axios.isCancel(error) && error?.response && !error.config?.suppressErrorToast) {
            const { status, data } = error.response;
            const noRoom = uploadRoomKind(data);
            if (noRoom) emitRequestError(noRoom);
            else if (status === 409 && data?.code === "archived") emitRequestError("archived");
        }
        return Promise.reject(error);
    });
    return instance;
};

/**
 * A request refused because the person has not allowed AI yet (the phone app's pages, MIP-3489):
 * ask them, and send it again on a yes. The toasts leave this refusal alone, which they would
 * call a permission problem.
 */
const attachAiConsent = (instance: AxiosInstance) =>
    instance.interceptors?.response?.use(undefined, async (error) => {
        if (!isAiConsentRefusal(error?.response?.status, error?.response?.data)) throw error;
        if (error.config && !error.config.askedAiConsent && (await askForAiConsent())) {
            return instance.request({ ...error.config, askedAiConsent: true });
        }
        error.response.data.error = getMessages().services.agent.aiNotAllowed;
        throw error;
    });

const attachInterceptors = (instance: AxiosInstance): AxiosInstance => {
    instance.interceptors.response.use(
        (response) => {
            _onApiHealthChange?.(false);
            [..._awaitingAnswer].forEach((once) => once());
            // Any save/send that carried an @mention may report users
            // who can't reach the surface. Handling it here covers
            // every mention surface at once — and the chat-message case
            // in particular, whose mention is dropped server-side and
            // has no other client-visible signal.
            notifyNonMemberMentions(response.data);
            return response;
        },
        (error) => {
            // Client-aborted requests (e.g. spotlight supersedes an
            // in-flight search when the user keeps typing) reject with
            // no `error.response` too — but they aren't a backend
            // health signal, they're a deliberate frontend action.
            // Without this guard, a few fast keystrokes cross the
            // API_DOWN threshold and pop the "API down" snackbar.
            if (axios.isCancel(error)) {
                return Promise.reject(error);
            }
            if (!error.response) {
                // Network / server-unreachable: owned by the persistent
                // "API down" banner. No transient toast — a failure either
                // has a response or it doesn't, so the banner and the toast
                // below are mutually exclusive and never double-fire.
                _onApiHealthChange?.(true, classifyUnreachable(error as AxiosError));
                return Promise.reject(error);
            }
            // HTTP error response while the server is reachable → transient
            // toast, classified by status. Skipped when the caller opted out
            // (`suppressErrorToast`), or on 401 — that's the auth-refresh path
            // (AuthContext retries / signs out), so toasting it would fire on
            // every normal token expiry.
            const status = error.response.status;
            // Answered by the question about AI, which is its own explanation.
            if (isAiConsentRefusal(status, error.response.data)) return Promise.reject(error);
            const quiet =
                error.config?.suppressErrorToast || error.config?.quietStatuses?.includes(status);
            if (!quiet && status !== 401) {
                const noRoom = uploadRoomKind(error.response.data);
                if (noRoom) {
                    // Before the lines by status: they would say "server error" or "plan limit".
                    emitRequestError(noRoom);
                } else if (status >= 500) {
                    emitRequestError("serverError");
                } else if (status === 403) {
                    emitRequestError("permissionDenied");
                } else if (status === 409 && error.response.data?.code === "archived") {
                    // A write refused because the project or group chat is archived (MIP-1693).
                    // Its own sentence, not the generic conflict line.
                    emitRequestError("archived");
                } else if (status === 429 || status === 413) {
                    // Plan limits: 429 = monthly creation caps / AI quotas,
                    // 413 = per-file upload size. Both carry
                    // `limit_reached: true` bodies from the tier system.
                    emitRequestError("limitReached");
                } else {
                    emitRequestError("requestFailed");
                }
            }
            return Promise.reject(error);
        }
    );
    // Last: a request it sends again has been through everything above.
    attachAiConsent(instance);
    return instance;
};

export const nonAuthApi = () => {
    return attachInterceptors(
        axios.create({
            baseURL: import.meta.env.VITE_API_BASE_URL,
            withCredentials: true,
            headers: {
                "Content-Type": "application/json",
            },
        })
    );
};

export const authApi = (accessToken: string | null | undefined) => {
    if (!accessToken || accessToken === "") {
        return null;
    }
    return attachInterceptors(
        axios.create({
            baseURL: import.meta.env.VITE_API_BASE_URL,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
            },
        })
    );
};
