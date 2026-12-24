import axios from "axios";

import { v3ApiBaseURL } from "../../services/v3Api";

/** What can be reported (`origin/services/reported_items.py`). Ids only: the server finds the
 *  person and the text itself. */
export type ReportItem =
    | { kind: "message"; messageId: string }
    | { kind: "task_comment"; taskId: number; commentId: number }
    | { kind: "task_body_comment"; taskId: number; commentId: string }
    | { kind: "note"; noteType: number; noteId: number }
    | { kind: "note_comment"; noteType: number; noteId: number; commentId: string }
    | { kind: "person"; teamId: string; userId: string };

export const REPORT_REASONS = [
    "harassment",
    "hate",
    "sexual",
    "spam",
    "private_info",
    "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_NOTE_MAX = 1000;

/** `code` is the server's; `failed` when it gave none (no network, a server error). */
export type SafetyFailure = { ok: false; code: string; status: number };
export type SafetyResult<T> = { ok: true; data: T } | SafetyFailure;

const call = async <T>(
    accessToken: string | null,
    method: "GET" | "POST" | "DELETE",
    path: string,
    data?: unknown
): Promise<SafetyResult<T>> => {
    if (!accessToken) return { ok: false, code: "failed", status: 401 };
    try {
        const res = await axios.request<T>({
            url: `${v3ApiBaseURL()}/api/v3/${path}`,
            method,
            data,
            headers: { Authorization: `Bearer ${accessToken}` },
            withCredentials: true,
            suppressErrorToast: true,
        });
        return { ok: true, data: res.data };
    } catch (error) {
        const res = axios.isAxiosError(error) ? error.response : undefined;
        const code = (res?.data as { code?: unknown } | undefined)?.code;
        return {
            ok: false,
            code: typeof code === "string" && code ? code : "failed",
            status: res?.status ?? 0,
        };
    }
};

/** A second report of the same thing by the same person is the same report. */
export const sendReport = (
    accessToken: string | null,
    body: { item: ReportItem; reason: ReportReason; note: string; toSupport: boolean }
): Promise<SafetyResult<{ report: { id: string; goesTo: "team" | "support" } }>> =>
    call(accessToken, "POST", "reports/", { ...body, note: body.note.trim() });

export type BlockedPerson = { person: { id: string; name: string }; blockedAt: string };

export const listBlocks = (accessToken: string | null) =>
    call<{ blocks: BlockedPerson[] }>(accessToken, "GET", "blocks/");

export const blockPerson = (accessToken: string | null, userId: string) =>
    call<{ block: BlockedPerson }>(accessToken, "POST", "blocks/", { userId });

export const unblockPerson = (accessToken: string | null, userId: string) =>
    call<unknown>(accessToken, "DELETE", `blocks/${encodeURIComponent(userId)}/`);
