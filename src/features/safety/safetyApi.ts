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
    | { kind: "person"; teamId: string; userId: string }
    // The person's own question is sent with the answer only when they agree (`includeQuestion`).
    | { kind: "assistant_answer"; runId: string; includeQuestion?: boolean };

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

export type ReportPerson = { id: string; name: string };
export type ReportOutcome = "kept" | "handled" | "item_deleted";
export type ReportKind = ReportItem["kind"];

/** The item as it was when it was reported. Which fields there are depends on the kind. */
export type ReportCopy = {
    text?: string;
    truncated?: boolean;
    /** Of an assistant answer, when the reporter agreed to send it. */
    question?: string;
    title?: string;
    sentAt?: string;
    chatId?: string;
    files?: { name: string }[];
    jobTitle?: string;
    customStatus?: string;
};

export type ReportRow = {
    id: string;
    item: { kind: ReportKind; messageId?: string };
    reason: ReportReason;
    team: { id: string; name: string } | null;
    goesTo: "team" | "support";
    /** Set when nobody in the team answered in time and support was asked too. */
    escalatedAt: string | null;
    status: "open" | "answered";
    outcome: ReportOutcome | null;
    createdAt: string;
    answeredBy: ReportPerson | null;
    reporter: ReportPerson | null;
    reportedPerson: ReportPerson | null;
};

/** `copy` is null some time after the answer: the words are kept for a while only. */
export type ReportDetail = ReportRow & {
    canDeleteItem: boolean;
    note: string;
    copy: ReportCopy | null;
};

const reportPath = (id: string) => `reports/${encodeURIComponent(id)}/`;

export const getReport = (accessToken: string | null, id: string) =>
    call<{ report: ReportDetail }>(accessToken, "GET", reportPath(id));

/** The open reports for Genos support. Empty for everybody else: the server decides who that is,
 *  and says so in `isSupport` (an older server does not). */
export const listSupportReports = (accessToken: string | null, before: string | null) =>
    call<{ reports: ReportRow[]; nextBefore: string | null; isSupport?: boolean }>(
        accessToken,
        "GET",
        `reports/?queue=support&status=open${before ? `&before=${encodeURIComponent(before)}` : ""}`
    );

export const answerReport = (
    accessToken: string | null,
    id: string,
    outcome: Exclude<ReportOutcome, "item_deleted">
) => call<{ report: ReportDetail }>(accessToken, "POST", `${reportPath(id)}answer/`, { outcome });

export const deleteReportedItem = (accessToken: string | null, id: string, tellAuthor: boolean) =>
    call<{ report: ReportDetail }>(accessToken, "POST", `${reportPath(id)}delete-item/`, {
        tellAuthor,
    });

/** A word the team may use although the word filter knows it. The server stores it folded
 *  (lower case, single spaces). */
export type AllowedWord = { id: number; word: string; addedAt: string };

export const ALLOWED_WORD_MAX = 64;

const allowedWordsPath = (teamId: string) => `teams/${encodeURIComponent(teamId)}/allowed-words/`;

/** The team's owner and editors only: anybody else gets `managers_only`. */
export const listAllowedWords = (accessToken: string | null, teamId: string) =>
    call<{ words: AllowedWord[] }>(accessToken, "GET", allowedWordsPath(teamId));

/** A word that is there already comes back as it is. */
export const addAllowedWord = (accessToken: string | null, teamId: string, word: string) =>
    call<{ word: AllowedWord }>(accessToken, "POST", allowedWordsPath(teamId), { word });

export const removeAllowedWord = (accessToken: string | null, teamId: string, id: number) =>
    call<unknown>(accessToken, "DELETE", `${allowedWordsPath(teamId)}${id}/`);
