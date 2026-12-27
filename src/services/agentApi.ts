// Streaming consumers for the agent endpoints.
//
//   POST /api/v2/agent/ask/      — start a fresh run
//   POST /api/v2/agent/decide/   — resume a paused run (approve / reject)
//   POST /api/v2/agent/runs/<run>/steps/<step>/undo/ — undo one approved write
//                                                      (plain JSON, not a stream)
//
// The first two endpoints stream NDJSON over POST and emit the same event
// vocabulary. Phase 7 added `tool_call_pending_approval`; Phase 8
// added `session_id` to the `done` event so the frontend can thread
// conversation history across multiple /ask/ calls.
//
// NDJSON event types:
//   {"type": "tool_call_start", "step", "tool_name", "arguments"}
//   {"type": "tool_call_result", "step", "tool_name", "summary", "duration_ms"?,
//        "edited"?, "edited_arguments"?, "undo"?}
//   {"type": "tool_call_error",  "step", "tool_name", "error", "duration_ms"?, "error_code"?, "refusal_code"?}
//   {"type": "tool_call_pending_approval",
//        "step", "tool_name", "arguments", "editable"?, "undoable"?, "undo_reason"?,
//        "approval_token", "run_id", "dropped_references"?}
//   {"type": "sources", "sources": [...]}
//   {"type": "answer_delta", "text": "..."}
//   {"type": "done", "session_id": "...", "elapsed_ms"?, "dropped_references"?}   ← session_id added in Phase 8
//   {"type": "error", "message": "..."}
//
// `duration_ms` (per-tool execution wall time) and `elapsed_ms` (whole
// stream wall time) are server-measured and OPTIONAL — older backends
// don't send them, and cache-hit results never carry a duration.
//
// Why fetch instead of axios: axios doesn't expose the response body
// as a ReadableStream in the browser. Native fetch + the body reader
// gives us token-by-token streaming.

import { clipSelectionText } from "../features/agentQA/askSelection";
import { asSkillsList, type SkillsList } from "../features/genos/skills/openSkillsList";
import type { SpotlightResult } from "../features/spotlight/types";
import { fetchAskingFirst, isAiConsentRefusal } from "../features/webPart/aiConsent";
import { canBuyHere } from "../features/webPart/webPart";
import { fmt, getMessages, resolveInitialLocale } from "../i18n";
import { cleanRejectReason } from "./agentRejectReason";
import { ANALYTICS_EVENTS } from "./analytics";
import { trackProductEvent } from "./productEvents";

const API_BASE = import.meta.env.VITE_API_BASE_URL as string;

export interface ToolCallStartPayload {
    step: number;
    tool_name: string;
    arguments: Record<string, unknown>;
}

/** Compact ref the backend attaches to approved create_note /
 * update_note / delete_note / restore_note_version results so the client
 * can refresh note caches and, for body updates, push the new blocks into
 * the live Yjs doc. `note_type` is the note FAMILY ("personal" covers My,
 * Team and Shared notes). `deleted: true` marks a delete_note (no
 * `changed_fields`); a restore reports `changed_fields: ["title", "body"]`
 * and carries no body. Absent on every other tool (and on older
 * backends). */
export interface ToolResultNoteRef {
    note_id: number;
    note_type: "personal" | "task" | "chat";
    title?: string;
    changed_fields?: string[];
    deleted?: boolean;
}

/** Ref the backend attaches to an approved delete_note_folder result: what
 * the folder delete destroyed. All the notes are personal-family (My Notes
 * and Team Notes both store personal-family notes). The id lists are
 * capped by the backend; `ids_truncated: true` means they were cut, so the
 * client reloads its lists instead of trusting them as complete. */
export interface ToolResultNoteFolderRef {
    folder_id: number;
    deleted_folder_ids: number[];
    deleted_note_ids: number[];
    ids_truncated: boolean;
}

/** Ref the backend attaches to an approved delete_project result: the
 * server has already deleted the project, so the client only drops its own
 * copies (sidebar entry, open page). Absent on every other tool (and on
 * older backends). */
export interface ToolResultProjectRef {
    project_id: number;
    deleted: true;
}

/** Ref the backend attaches to an approved delete_task_attachment result (MIP-1563,
 * AGENT_PARITY_TOOLS): the server has already deleted the file, so the client only forgets
 * its own cached copy of the task, which still lists it. Absent on every other tool (and on
 * older backends). */
export interface ToolResultTaskAttachmentRef {
    task_id: number;
    attachment_id?: number;
    deleted: true;
}

/** Ref the backend attaches to an approved `manage_milestone` result that converted a root task
 * to a milestone (or a milestone to a task) or moved a milestone to another project (MIP-1564,
 * AGENT_PARITY_TOOLS). The server has already done it; the client drops its own copy of the
 * converted row and re-reads the projects it touched. `milestone_id` is the live milestone, or the
 * one a conversion retired; `from_project_id` is set on a move. Absent on every other result (and
 * on older backends). */
export interface ToolResultMilestoneChangeRef {
    kind: "convert" | "move";
    direction?: "task_to_milestone" | "milestone_to_task";
    task_id?: number;
    milestone_id?: number;
    project_id?: number;
    from_project_id?: number;
}

/** Ref the backend attaches to an approved `create_`, `update_` or `delete_calendar_event` result
 * (MIP-1059, AGENT_PARITY_TOOLS): the event the write made, changed or removed. Nothing is pushed to
 * the browser when a calendar changes, so the calendar grid re-reads the source this names. `start`,
 * `end` and `all_day` are present when the write returned the event (a create, an update that changed
 * something); a delete carries none, and its `deleted` is true. `calendar_id` is Google's id, or
 * `primary`. Absent on every other result, on a write that was refused, and on older backends. */
export interface ToolResultCalendarEventRef {
    action: "create" | "update" | "delete";
    account_id: string;
    calendar_id: string;
    event_id: string;
    start?: string;
    end?: string;
    all_day?: boolean;
    deleted?: boolean;
}

/** What an approved write's result carries when what undo needs was really
 * stored (genos-api `agent/undo.py`, `event_info`). It, and not `undoable` on
 * the approval card, decides whether Undo is offered. `available_until` is an
 * ISO instant. Absent on a read, on a write nothing was stored for, and on
 * older backends. */
export interface ToolResultUndoRef {
    step_id: number;
    available_until: string;
}

export interface ToolCallResultPayload {
    step: number;
    tool_name: string;
    summary: string;
    // An approved write the person edited first (genos-api #570): `edited` is
    // true and `edited_arguments` holds `{path: value}` for what they typed,
    // the values that actually ran. Both are absent on a plain approve, on
    // every read, and against older backends.
    edited?: boolean;
    edited_arguments?: Record<string, unknown>;
    note?: ToolResultNoteRef;
    note_folder?: ToolResultNoteFolderRef;
    // Server-measured execution time for THIS call. The client can't
    // time it from event arrival: parallel batches emit every start
    // before any result, so arrival deltas would pin the whole batch
    // wall-clock on the first call. Absent on older backends and on
    // session-cache hits (nothing executed).
    duration_ms?: number;
    project?: ToolResultProjectRef;
    task_attachment?: ToolResultTaskAttachmentRef;
    milestone_change?: ToolResultMilestoneChangeRef;
    calendar_event?: ToolResultCalendarEventRef;
    undo?: ToolResultUndoRef;
}

export interface ToolCallErrorPayload {
    step: number;
    tool_name: string;
    error: string;
    // Chat writes only (genos-api `agent/chat_write.py`, MIP-3582): why the approval was
    // refused, one of the `out_of_date_code` values, for the app's own words. Absent for
    // every other error and on older backends.
    error_code?: string;
    // Why a step ended with no refused card (MIP-3758): `rejected` (by the person), or why the
    // card could not be prepared (a chat write's reason, else `not_possible`). Absent otherwise.
    refusal_code?: string;
    // See ToolCallResultPayload.duration_ms. Absent when no tool ran
    // (unknown tool, user-rejected write) and on older backends.
    duration_ms?: number;
}

export interface PendingApprovalPayload {
    step: number;
    tool_name: string;
    arguments: Record<string, unknown>;
    // The argument paths the person may change before approving
    // (`title`, `updates[3].priority`): exactly the paths /decide/ accepts in
    // `edited_args`, in display order. `[]` for a tool with nothing editable.
    // Absent against older backends, which read the same as `[]`. At these
    // paths `arguments` already holds the value as the tool will receive it.
    editable?: string[];
    // A PREDICTION of whether this call could be undone once approved
    // (genos-api `undo.proposal`): the card says so BEFORE the person approves.
    // `false` comes with `undo_reason`, one of `UNDO_REASONS` below. Absent
    // against older backends, which reads as "no claim" (not as undoable). Whether
    // Undo is shown afterwards is the result event's `undo`, never this.
    undoable?: boolean;
    undo_reason?: string;
    // Chat writes only (genos-api `agent/chat_write.py`, MIP-3519): who receives the
    // message and what will be stored. Read with `readChatCard`; absent otherwise.
    chat?: unknown;
    approval_token: string;
    run_id: string;
}

/** Why a proposed write can't be undone: the codes the card has copy for. A
 * code outside the list reads as the generic one. */
export const UNDO_REASONS = [
    "irreversible_delete",
    "notified_people",
    "no_snapshot",
    "unsupported_fields",
    "not_yet",
] as const;
export type UndoReason = (typeof UNDO_REASONS)[number];

// What a 422 from /decide/ says: the person's edits cannot be applied. The
// approval was NOT spent, the run is still awaiting it, and the same token
// still works. `fieldErrors` maps each offending path (as the client sent it)
// to a sentence for a person (English, from the server).
export interface EditsRejected {
    message: string;
    fieldErrors: Record<string, string>;
}

export type AgentEvent =
    | { type: "sources"; sources: SpotlightResult[] }
    | { type: "answer_delta"; text: string }
    | {
          type: "done";
          session_id?: string;
          run_id?: string;
          elapsed_ms?: number;
          dropped_references?: unknown;
      }
    | { type: "error"; message: string }
    | ({ type: "tool_call_start" } & ToolCallStartPayload)
    | ({ type: "tool_call_result" } & ToolCallResultPayload)
    | ({ type: "tool_call_error" } & ToolCallErrorPayload)
    | ({
          type: "tool_call_pending_approval";
          // What the ask could not use (MIP-1585): on the card's own event, since a run that pauses
          // sends no `done` until the person decides. Not part of the card (`PendingApprovalPayload`).
          dropped_references?: unknown;
      } & PendingApprovalPayload);

interface BaseStreamHandlers {
    // The conversation the answer belongs to, told before its first event (`X-Genos-Session`), so
    // an answer that is stopped, breaks off or fails keeps it (`onDone` says it again).
    onSession?: (sessionId: string) => void;
    onSources: (sources: SpotlightResult[]) => void;
    onDelta: (text: string) => void;
    // `elapsedMs` = the stream's total wall time, server-measured
    // (undefined on older backends). On a /decide/ resume it covers the
    // resumed segment only — the human approval wait isn't counted.
    // `droppedReferences` (MIP-1058, MIP-1585) = what the ask pointed at and the server could not
    // use, as kinds; see `DroppedReference`. Absent when nothing was dropped and with the server
    // flag off. The `done` of an /ask/ carries it, and so does the `done` of a resumed /decide/ leg
    // (what the ask dropped, and what the decision could not use again): a caller that kept the
    // card's list merges the two with `mergeDroppedReferences`.
    onDone: (
        sessionId?: string,
        runId?: string,
        elapsedMs?: number,
        droppedReferences?: DroppedReference[]
    ) => void;
    // `skillList`: the ask ran a skill that is not installed (MIP-2589); where to install it.
    onError: (message: string, detail?: { skillList?: SkillsList }) => void;
    onToolStart?: (payload: ToolCallStartPayload) => void;
    onToolResult?: (payload: ToolCallResultPayload) => void;
    onToolError?: (payload: ToolCallErrorPayload) => void;
    // `droppedReferences` (MIP-1585) = the same kinds as on `onDone`, said on the card's own event
    // because a run that pauses sends no `done` until the person decides. A second argument, and only
    // when there is something in it, so a card without the field calls this exactly as before.
    onPendingApproval?: (
        payload: PendingApprovalPayload,
        droppedReferences?: DroppedReference[]
    ) => void;
}

/** What the server could not use of what an ask pointed at (genos-api `agent_views`, MIP-1058): the
 *  `dropped_references` of the terminal `done` event. Kinds only, never counts, and the same word
 *  whether the thing was missing, deleted, unreadable, out of the member's history window or
 *  malformed, so nothing is learned about which. `"message"` also comes back when MORE than 3
 *  messages were sent and all of them resolved (the first 3 are read, the rest dropped). The run
 *  itself still happened, as a plain question. Absent when nothing was dropped.
 *
 *  A run that pauses for a write approval sends no `done` until the person decides, so (MIP-1585)
 *  the same field also rides the approval card's `tool_call_pending_approval` event, and the `done`
 *  of the resumed /decide/ leg repeats it with what the decision could not use again. `"task"` is
 *  new there: the task or milestone the conversation is about, no longer usable at the decision
 *  (the same word whether it is gone, deleted or no longer the member's). A message that was only
 *  the SOURCE of a selection and became unusable comes back as `"message"` on that leg.
 *
 *  Behind the server's `AGENT_PARITY_FOLLOWUPS` flag (genos-api #909, MIP-1590) the decision also
 *  reads every mentioned object again with the member's access NOW and names the KIND of each one
 *  it can no longer use: `task` (again), `note`, `project`, `chat`, `group`, `user`, `todo` and
 *  `calendar_event` (`mentions.rebuild_block`: the mention kinds, minus `message`, which has its own
 *  block). The same word for missing, unreadable and deleted. So the eleven kinds below are the
 *  whole list the server can send; a kind from a newer server is ignored (`asDroppedReferences`). */
export const DROPPED_REFERENCES = [
    "message",
    "selection",
    "selected_from",
    "task",
    "note",
    "project",
    "chat",
    "group",
    "user",
    "todo",
    "calendar_event",
] as const;
export type DroppedReference = (typeof DROPPED_REFERENCES)[number];

/** The `dropped_references` of a `done` or a card event as a clean list: only kinds this client
 *  knows, each once, in the server's order. Anything else (not an array, a kind from a newer
 *  server) is ignored, so an unknown word can never reach a sentence. `undefined` when there is
 *  nothing to say. */
export const asDroppedReferences = (raw: unknown): DroppedReference[] | undefined => {
    if (!Array.isArray(raw)) return undefined;
    const out: DroppedReference[] = [];
    for (const kind of raw) {
        if (
            (DROPPED_REFERENCES as readonly unknown[]).includes(kind) &&
            !out.includes(kind as DroppedReference)
        ) {
            out.push(kind as DroppedReference);
        }
    }
    return out.length > 0 ? out : undefined;
};

export interface ThreadContext {
    chatType: number;
    chatId: number;
    threadId: number;
}

// Scope for "Ask about this note". Mirrors ThreadContext for the note
// surface: `noteType` is the integer code (1=Personal, 2=Task, 3=Chat),
// `noteId` is the row id. `noteType=4` (Shared) is normalised to 1 by
// the caller — it's a UI bucket, not a separate backend table.
export interface NoteContext {
    noteType: 1 | 2 | 3;
    noteId: number;
}

// Scope for "Ask Genos about this task or milestone" (MIP-1057, genos-api #874, behind the server's
// `AGENT_PARITY_TOOLS` flag, which the client cannot see). `taskId` is the numeric `TaskMaster.task_id`
// (`task.id` in the app): for a MILESTONE it is the id of its backing task row (the `taskId` the
// milestone payload carries), never the `milestone_id` and never the display id ("MIP-12"). The
// server reads whether the row is a milestone, so the client cannot declare it. The ask's `team_id`
// must be the team that OWNS the task (for a task of a project shared from another team: the host
// team), because the server does not re-align a nested id. With the flag off `task_context` is
// ignored like any unknown field (never a 4xx).
export interface TaskContext {
    taskId: number;
}

/** Whether `id` is something the server accepts as a task id (a positive integer). Anything else is
 *  a 400 there, so the client never builds the request. */
export const isTaskId = (id: unknown): id is number =>
    typeof id === "number" && Number.isSafeInteger(id) && id > 0;

// One structured @/# mention attached to an ask — the wire shape of the
// backend's `mentions` array (see genos-api `agent/mentions.py`). Int
// codes mirror ThreadContext/NoteContext; `label` is advisory only (the
// server re-resolves canonical titles and ACL-checks every entry,
// silently dropping what the user can't read). Built from the picker's
// refs via `toWireMentions` in features/agentQA/mentions.
export type AgentMentionPayload =
    // MIP-1058 (AGENT_PARITY_TOOLS): a chat message, by its v3 `Message.id` (never the per-channel
    // sequence number). The server reads it with the asker's own chat access, drops one it cannot
    // read, and never puts `label` into a prompt. With the flag off it drops the entry as an unknown
    // kind and the question goes without it.
    | { type: "message"; message_id: string; label: string }
    | { type: "user"; user_id: string; label: string }
    | { type: "task"; task_id: number; label: string }
    | { type: "note"; note_type: 1 | 2 | 3; note_id: number; label: string }
    | { type: "chat"; chat_type: number; chat_id: string; label: string }
    | { type: "project"; project_id: number; label: string }
    | { type: "group"; group_id: number; label: string }
    | { type: "todo"; item_id: number; label: string }
    // MIP-1059 (AGENT_PARITY_TOOLS): the event is named by its three ids. The server checks only that
    // `account_id` is one of the requester's own Google accounts, drops anything malformed or foreign
    // silently, reads nothing from Google at ask time, and never puts `label` into a prompt. With the
    // flag off it drops the entry as an unknown kind and the question goes without it.
    | {
          type: "calendar_event";
          account_id: string;
          calendar_id: string;
          event_id: string;
          label: string;
      };

/** The 409 `skill_needs_confirmation` of an ask: which skill version needs the person's yes first,
 *  and why (`outside` = another author's, `harmful` = a copy of a skill taken down as harmful).
 *  `message` is the server's own sentence, for a host that cannot show the card. */
export type SkillNeedsConfirmation = {
    skillId: string;
    versionNo: number;
    outside: boolean;
    harmful: boolean;
    message: string;
};

/** Reads a 409 body as `skill_needs_confirmation`; anything that cannot name a skill version is not
 *  one (the turn then fails like any other 409). */
const asSkillNeedsConfirmation = (data: unknown): SkillNeedsConfirmation | null => {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const d = data as Record<string, unknown>;
    if (d.code !== "skill_needs_confirmation") return null;
    if (typeof d.skillId !== "string" || d.skillId === "") return null;
    if (typeof d.versionNo !== "number" || !Number.isInteger(d.versionNo) || d.versionNo < 0) {
        return null;
    }
    return {
        skillId: d.skillId,
        versionNo: d.versionNo,
        outside: d.outside === true,
        harmful: d.harmful === true,
        message: typeof d.error === "string" ? d.error : "",
    };
};

export interface AskAgentArgs extends BaseStreamHandlers {
    query: string;
    teamId: string;
    accessToken: string | null;
    sessionId?: string;
    // Structured @/# mentions the user picked in the input. Omitted
    // entirely when empty so older backends see an unchanged payload.
    mentions?: AgentMentionPayload[];
    // The Genos skill the question runs (MIP-2042): `{ id }` is the picker's exact choice, `{ name }` a
    // typed `/name` the server resolves (mine > team > installed). The question is still what the
    // person typed, `/name` included; the skill's text goes to the agent from the server.
    skill?: { id: string; version_no?: number } | { name: string; optional?: boolean };
    // A passage of text the member selected (MIP-1058): `selected_text` on the wire, with
    // `selectedFrom` (`selected_from`) naming where it came from when that has an id. Both are
    // omitted unless the text has something in it; the text is cut at the server's 4,000 characters
    // before it is sent. With the server flag off they are ignored, no error.
    selectedText?: string;
    selectedFrom?: AgentMentionPayload;
    // The ids of the note blocks the selection covers (MIP-3275), sent as `selected_blocks` with a note as
    // `selectedFrom`; the server ignores them otherwise or while its switch is off.
    selectedBlocks?: string[];
    // Web-search gating is server-side only: the backend reads the user's
    // persisted `spotlight_web_search_enabled` preference (the Settings
    // toggle writes it via PATCH /user/preferences/spotlight-web-search/).
    // The old per-request `allow_web_search` flag was removed — a stale
    // client could send it wrong and silently drop the tool.
    // When set, the agent scopes its answer to one specific chat thread:
    // the backend injects the thread's summary into the system prompt
    // and pre-seeds a source chip for it. The FULL tool set (including
    // write tools — so "create a milestone and tasks from this chat"
    // works here) stays available; only the user's persisted web-search
    // preference gates tools. Used by the "Ask about this thread" modal
    // launched from ThreadChatPaneHeader. When omitted, the normal
    // Spotlight agent behavior applies.
    threadContext?: ThreadContext;
    // Mirror of `threadContext` for the per-note Ask flow. Used by the
    // "Ask about this note" modal launched from NoteHeaderActions —
    // injects the note's summary into the system prompt and binds the
    // session to (note_type, note_id) so a reopen restores prior Q&A.
    // Mutually exclusive with `threadContext`; the backend rejects
    // requests with both set.
    noteContext?: NoteContext;
    // The task or milestone this conversation is about (MIP-1057): `task_context: {task_id}` on the
    // wire. The server binds the session to the task, reuses the person's newest one for it when no
    // `sessionId` is sent, and never touches the general (Cmd-K) session. Mutually exclusive with
    // `threadContext` and `noteContext` (a 400), so a caller sets ONE of the three. Left off the wire
    // unless `taskId` is a positive integer. The caller also keeps sending the task as a `#` mention:
    // with the flag off that mention is what makes the ask about the task.
    taskContext?: TaskContext;
    // Called when the server answers 404 to an ask that carried `taskContext`: the task is deleted, or
    // the person lost access to it (one answer for both, and for a task that never existed). The
    // stream's `onError` follows with a calm sentence of ours (never the server's English), so a host
    // that only wants the sentence can ignore this. A 404 is final: the caller must not send the same
    // `taskContext` again.
    onTaskNotFound?: () => void;
    // Called INSTEAD of `onError` when the server answers 409 `skill_needs_confirmation` (MIP-2192):
    // the skill is an outside author's version, or a copy of one an operator took down as harmful,
    // and the person has not confirmed it yet. Nothing ran and nothing was spent, so this is no
    // failure: the host shows the first-run card and may re-send the same ask once the person
    // confirms. No other handler is called. Without it the 409 falls through to `onError`.
    onSkillNeedsConfirmation?: (info: SkillNeedsConfirmation) => void;
    // When true, the backend ignores any existing session for this user
    // (both `sessionId` and any per-thread/per-note session) and creates
    // a fresh AgentSession. Used by the "Clear conversation" button so
    // the next ask doesn't accidentally inherit the cleared turns via
    // the per-entity lookup.
    newConversation?: boolean;
    // When true, the ask continues a conversation whose transcript the
    // user can SEE (live overlay/page turns, or a session restored from
    // history). The backend then reuses `sessionId` even past its idle
    // TTL — bounded by the user's history-retention window — instead of
    // silently minting a fresh session under a visible transcript.
    // Omitted when false so older backends see an unchanged payload.
    resume?: boolean;
    signal?: AbortSignal;
}

export interface DecideAgentArgs extends BaseStreamHandlers {
    runId: string;
    approvalToken: string;
    decision: "approve" | "reject";
    // The edits made on the card: a flat `{path: new value}` patch carrying
    // ONLY what changed. Sent on an approve and never on a reject (the server
    // answers 400 to that); an empty patch is a plain approve and is left off
    // the wire.
    editedArgs?: Record<string, unknown>;
    // The person's own reason for a reject (MIP-889), already trimmed and capped
    // by the card (`services/agentRejectReason.ts`). Sent on a reject only, and only
    // when there is something in it: no reason is exactly the old body.
    reason?: string;
    accessToken: string | null;
    signal?: AbortSignal;
    // Called INSTEAD of `onError` when the server refuses the edits with a 422
    // `{error, field_errors}`. That is not a stream and not a failure of the
    // run: nothing was approved or run, and the card still works. No other
    // handler is called. Without this handler a 422 falls through to `onError`
    // like any other non-OK answer.
    onEditsRejected?: (rejection: EditsRejected) => void;
}

// One quota dimension's snapshot — `null` limit means unlimited for
// this tier. Reused across endpoints (AgentFeatures, AgentModels) so
// the frontend handles all three quota types uniformly.
export interface QuotaBlock {
    used: number;
    limit: number | null;
}

// Monthly quota dimensions (task/note creations) carry the window
// label so the Plan & Usage UI never hardcodes which keys are monthly.
export interface MonthlyQuotaBlock extends QuotaBlock {
    period: "month";
}

export type SubscriptionTier = "free" | "core" | "pro" | "max" | "enterprise";

// Monthly AI credit balance. PRESENT ⇔ the backend runs credits as the
// authoritative limit (`AI_CREDITS_AUTHORITATIVE`). Its presence is the
// render switch — the same contract `AgentModels.efforts` uses, and for
// the same reason: either side can deploy first, and a client showing a
// credit balance while the server still enforces daily ask counts would
// be lying about what actually limits the user.
//
// Values are WHOLE credits with 2 decimals, not milli — a request can
// cost 0.11 credits, so rounding to integers would show "0 left" to
// someone who can still ask. `unlimited` (enterprise) carries nulls
// rather than omitting the block, which would read as "not on credits".
export interface CreditsBlock {
    unlimited: boolean;
    balance: number | null;
    limit: number | null;
    used: number | null;
    // ISO instant the allowance resets (first moment of next UTC month).
    // A date rather than a day count so a page left open overnight
    // can't disagree with the server about "days remaining".
    period_end_iso: string;
    // The most a single request can be charged. Below this, asking
    // starts failing — which is the moment the UI needs to warn about,
    // not zero.
    per_request_max: number;
    // Credits bought as one-off packs. A SEPARATE possession: the
    // monthly allowance is spent first and this is what remains after
    // it, and unlike the allowance it never expires.
    //
    // Optional because a server that predates packs does not send it —
    // the same payload-shape convention `credits` itself uses. `null`
    // on an unlimited plan.
    purchased_balance?: number | null;
    // Of `used`, the credits spent this month on searches by connected AI
    // apps (MCP `search_workspace`, MIP-1965). Shown as its own line.
    // Optional: an older server does not send it; `null` on unlimited.
    mcp_search_used?: number | null;
}

// The single fetch behind Settings → Plan & Usage: the user's
// EFFECTIVE tier (own tier, or a paying team's plan — `tier_source`
// says which, `tier_team` names the granting team) plus every
// metered/limited dimension. The Settings UI also uses
// `web_search.limit > 0` to surface the "your tier has no web search
// quota" warning up front instead of a mid-stream ToolError.
// The four newer fields are absent from older backends — keep reads
// null-safe.
export interface AgentFeatures {
    tier: SubscriptionTier;
    tier_source?: "personal" | "team";
    tier_team?: string | null;
    // End of the first-month Core trial (ISO timestamp). Present (non-null) ONLY
    // while the trial is what gives this account its plan: a payer, a paying
    // team's member, or an account whose trial ended gets null/absent.
    trial_ends_at?: string | null;
    llm_ask: QuotaBlock;
    web_search: QuotaBlock;
    task_create?: MonthlyQuotaBlock;
    note_create?: MonthlyQuotaBlock;
    message_retention_days?: number | null; // null = unlimited history
    upload_max_mb?: number | null; // null = no tier file cap
    // What the member's own uploads take, and what the plan allows (null = no limit) (MIP-4075).
    // Absent on an older server.
    upload_storage?: { used_bytes: number; limit_bytes: number | null };
    // Present ⇔ credits are authoritative. When set, `llm_ask` and
    // `web_search` are still returned (old clients, and Free's abuse
    // breaker still uses the ask counter) but no longer describe any
    // limit the user is subject to — render credits instead.
    credits?: CreditsBlock;
    // UX-pillar capability dimensions (UX tier model). Optional so an
    // older backend still type-checks; permissive for every tier until
    // the server-side flip. `integrations` drives the Integrations
    // page locks; the others let in-app UI adapt without new fetches.
    agent_tool_level?: "read" | "act" | "organize";
    max_effort?: "low" | "medium" | "high";
    auto_effort?: boolean;
    agent_memory?: "none" | "own" | "team";
    agent_history_retention_days?: number | null;
    integrations?: ("web" | "google_calendar" | "github")[];
    // Present ⇔ the server's HTML_NOTES switch is on (MIP-2215), so its presence is how the client
    // knows to offer `.html` import. `max_bytes` is the plan's page limit; null = the plan has no
    // HTML notes (Free). `max_storage_bytes` is the plan's HTML storage quota and `used_bytes`
    // what the member's kept pages take of it (MIP-2453); absent on an older server.
    html_notes?: {
        max_bytes: number | null;
        max_storage_bytes?: number | null;
        used_bytes?: number | null;
    };
}

export async function fetchAgentFeatures(accessToken: string): Promise<AgentFeatures | null> {
    try {
        const resp = await fetch(`${API_BASE}/agent/features/`, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!resp.ok) return null;
        return (await resp.json()) as AgentFeatures;
    } catch {
        return null;
    }
}

// The signed-in member's own AI credit usage (MIP-1971): this month by job and the newest charges
// (a page of 5; MIP-2024 pages the rest by `next_cursor`). `job` is a key the client translates; an
// unknown one is shown as "other", with the raw `source` the ledger recorded.
export type CreditUsageJob = "ask" | "connected_app" | "schedule" | "summary" | "other";

export interface CreditUsage {
    // Same block as `AgentFeatures.credits`; null when credits are not the plan's limit.
    credits: CreditsBlock | null;
    tier: SubscriptionTier;
    period: string;
    period_end_iso: string | null;
    by_job: { job: CreditUsageJob; count: number; credits: number }[];
    month_total_credits: number;
    recent: CreditCharge[];
    /** Pass as `cursor` for the next page of charges; null on the last one. */
    next_cursor: number | null;
}

export interface CreditCharge {
    id: number;
    at: string;
    job: CreditUsageJob;
    credits: number;
    detail: string;
    /** The raw ledger source, only on a charge no job names ("other"); else "". */
    source: string;
}

export interface CreditChargesPage {
    recent: CreditCharge[];
    next_cursor: number | null;
}

export async function fetchCreditUsage(accessToken: string): Promise<CreditUsage | null> {
    try {
        const resp = await fetch(`${API_BASE}/agent/credits/usage/`, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!resp.ok) return null;
        return (await resp.json()) as CreditUsage;
    } catch {
        return null;
    }
}

/** The next page of Recent charges after `cursor` (the previous page's `next_cursor`). */
export async function fetchCreditCharges(
    accessToken: string,
    cursor: number,
    limit = 10
): Promise<CreditChargesPage | null> {
    try {
        const resp = await fetch(
            `${API_BASE}/agent/credits/usage/?cursor=${encodeURIComponent(cursor)}&limit=${limit}`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!resp.ok) return null;
        const body = (await resp.json()) as CreditChargesPage;
        return { recent: body.recent ?? [], next_cursor: body.next_cursor ?? null };
    } catch {
        return null;
    }
}

// Provider/model picker payload — drives Settings → Spotlight → AI Model.
// `daily_limit` is null when no per-model quota applies to this user
// (e.g. paid tier on a cheap model not listed in MODEL_DAILY_QUOTAS).
// `current` reflects the user's saved preference after stale-pref
// fallback, so the picker can pre-select it without the consumer
// duplicating the resolution logic.
export interface AgentModelEntry {
    provider: string;
    model: string;
    label: string;
    note: string;
    daily_limit: number | null;
    used_today: number;
}

// One (provider, effort) row when the backend runs effort levels.
// `model`/`model_label` are what the effort currently maps to;
// daily_limit/used_today are that model's existing quota counters
// (quota stays keyed on model ids server-side — this is a re-label).
export interface AgentEffortEntry {
    provider: string;
    effort: "low" | "medium" | "high";
    model: string;
    model_label: string;
    daily_limit: number | null;
    used_today: number;
    // True when this rung sits above the tier's max_effort ceiling —
    // the server would CLAMP it, so the picker renders it locked with
    // an upgrade hint instead of offering it. Optional: absent on
    // older backends means nothing is locked.
    locked?: boolean;
}

export interface AgentModels {
    tier: SubscriptionTier;
    // `effort` present only when the backend has AGENT_EFFORT_LEVELS on.
    current: { provider: string; model: string; effort?: string };
    models: AgentModelEntry[];
    // Present ⇔ the backend runs effort levels. Its PRESENCE is the
    // render switch: effort picker when set, legacy model picker
    // otherwise — which makes FE/API deploys skew-proof in both
    // directions (no FE flag to coordinate).
    efforts?: AgentEffortEntry[];
    // The tier's effort ceiling (present alongside `efforts` on newer
    // backends). Rungs above it come back `locked: true`.
    max_effort?: "low" | "medium" | "high";
    // Cross-cutting per-tier daily quotas, mirroring AgentFeatures.
    // Folded into this payload so the Settings UI loads everything it
    // needs in one round-trip.
    limits: {
        llm_ask: QuotaBlock;
        web_search: QuotaBlock;
    };
    // Present ⇔ credits are authoritative — see `CreditsBlock`. When
    // set, the per-model `daily_limit` / `used_today` rows describe caps
    // the server no longer enforces, so the picker must stop showing
    // them: a cap that does not apply is worse than no cap at all.
    credits?: CreditsBlock;
}

export async function fetchAgentModels(accessToken: string): Promise<AgentModels | null> {
    try {
        const resp = await fetch(`${API_BASE}/agent/models/`, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!resp.ok) return null;
        return (await resp.json()) as AgentModels;
    } catch {
        return null;
    }
}

// One row of the History list. Mirrors the AgentSessionsListView
// payload — first_query is the user's first question in the session,
// already truncated server-side (~140 chars) for a short list row.
export interface AgentSessionSummary {
    session_id: string;
    created_at: string;
    last_active_at: string;
    first_query: string;
    turn_count: number;
    // Pinned rows are returned first and are exempt from the recent-list
    // cap, so a pin keeps a session reachable however old it gets.
    is_pinned: boolean;
}

// One completed turn inside a past session. `answer` is the final text
// the model produced; `error` is non-null when the turn ended with a
// fatal error (status="error"). status="rejected" is a valid terminal
// state from the write-tool approval flow — answer is present, error
// is null. `sources` is rebuilt server-side from the persisted tool
// results so inline citation tokens in the answer can resolve to
// clickable previews the same way they do in the live view.
export interface AgentSessionTurn {
    run_id: string;
    query: string;
    answer: string;
    status: string;
    error: string | null;
    started_at: string;
    sources: SpotlightResult[];
    // The turn's approved writes that have an undo, oldest first (one run can
    // approve several): empty for none, absent against older backends. Whether
    // one can STILL be undone is not known here, only when it is tried.
    undo?: AgentSessionUndo[];
    // The Genos skill this turn ran (MIP-2189, `GENOS_SKILLS`): the reference only (id, the version that
    // ran, 0 = the owner's draft, and the slug), so "Retry" from history runs it again. Null or absent
    // for a plain ask and against older backends.
    skill?: { id: string; version_no: number; slug: string } | null;
    // Only on a turn with `status: "awaiting_approval"` (MIP-2604): the card the stream sent when the
    // run paused, or null when there is nothing left to decide. Absent against older backends.
    pending_approval?: PendingApprovalPayload | null;
    /** The paused write is older than the server lets anyone decide (7 days, MIP-2613). */
    approval_expired?: boolean;
    // Only on a turn with a card (MIP-2627): the kinds the card event's `dropped_references`
    // carried. Raw: read it with `asDroppedReferences`. Absent when nothing was dropped and
    // against older backends.
    dropped_references?: unknown;
}

export interface AgentSessionUndo {
    step_id: number;
    // The step's index within its run.
    step: number;
    tool_name: string;
    available_until: string;
    // Set once the write was undone.
    undone_at: string | null;
}

export interface AgentSessionDetail {
    session_id: string;
    created_at: string;
    last_active_at: string;
    turns: AgentSessionTurn[];
}

// Response from POST /agent/thread-summary/.
//
// `generated` distinguishes a fresh LLM call from a cache hit, so the UI
// can show a "just refreshed N seconds ago" badge. `fingerprint` is an
// opaque cache key (composite of max_message_id + count + max edit ts);
// the client compares it to a re-fetched value to detect that new
// messages have arrived and offer the user a "Refresh summary?" banner.
//
// `agent_session_id` + `turns` hydrate the modal's Q&A history for this
// user on this thread, so reopening the modal (even after a page reload)
// restores the conversation. Null/empty when the user has never asked
// a follow-up here.
export interface ThreadSummaryResponse {
    summary: string;
    generated: boolean;
    last_updated_iso: string;
    message_count: number;
    fingerprint: string;
    agent_session_id: string | null;
    turns: AgentSessionTurn[];
}

// Response from POST /agent/note-summary/. Same shape as
// `ThreadSummaryResponse` plus a `body_length` snapshot (used for the
// fingerprint and for the "X char note" hint when the body is empty)
// and the note's title at gen time.
export interface NoteSummaryResponse {
    summary: string;
    generated: boolean;
    last_updated_iso: string;
    body_length: number;
    fingerprint: string;
    note_title: string;
    agent_session_id: string | null;
    turns: AgentSessionTurn[];
}

export async function fetchNoteSummary(args: {
    accessToken: string | null;
    teamId: string;
    noteContext: NoteContext;
    forceRegenerate?: boolean;
    signal?: AbortSignal;
}): Promise<NoteSummaryResponse> {
    if (!args.accessToken) {
        throw new Error(getMessages().services.agent.notSignedIn);
    }
    const resp = await fetchAskingFirst(`${API_BASE}/agent/note-summary/`, {
        method: "POST",
        signal: args.signal,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${args.accessToken}`,
        },
        body: JSON.stringify({
            team_id: args.teamId,
            note_type: args.noteContext.noteType,
            note_id: args.noteContext.noteId,
            ...(args.forceRegenerate ? { force_regenerate: true } : {}),
        }),
    });
    if (!resp.ok) {
        let msg = fmt(getMessages().services.agent.serverReturned, { status: resp.status });
        try {
            const data = await resp.json();
            if (data?.error) msg = data.error;
            if (isAiConsentRefusal(resp.status, data)) {
                msg = getMessages().services.agent.aiNotAllowed;
            }
            msg = dailyLimitRefusal(resp.status, data) ?? msg;
            if (isMonthlyLimitRefusal(resp.status, data)) {
                msg = getMessages().services.agent.monthlyLimit;
            }
            if (isOutOfCreditsRefusal(resp.status, data)) {
                msg = getMessages().services.agent.outOfCredits;
            }
        } catch {
            // ignore
        }
        throw new Error(msg);
    }
    return (await resp.json()) as NoteSummaryResponse;
}

// Why this is its own non-streaming endpoint (and not a flavor of
// /ask/): a thread summary is a short, terminal artifact — there's no
// follow-up loop, no tools called, no sources to attach. Streaming
// chunks would just complicate the client for ~300 words of output.
export async function fetchThreadSummary(args: {
    accessToken: string | null;
    teamId: string;
    threadContext: ThreadContext;
    forceRegenerate?: boolean;
    signal?: AbortSignal;
}): Promise<ThreadSummaryResponse> {
    if (!args.accessToken) {
        throw new Error(getMessages().services.agent.notSignedIn);
    }
    const resp = await fetchAskingFirst(`${API_BASE}/agent/thread-summary/`, {
        method: "POST",
        signal: args.signal,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${args.accessToken}`,
        },
        body: JSON.stringify({
            team_id: args.teamId,
            chat_type: args.threadContext.chatType,
            chat_id: args.threadContext.chatId,
            thread_id: args.threadContext.threadId,
            ...(args.forceRegenerate ? { force_regenerate: true } : {}),
        }),
    });
    if (!resp.ok) {
        let msg = fmt(getMessages().services.agent.serverReturned, { status: resp.status });
        try {
            const data = await resp.json();
            if (data?.error) msg = data.error;
            if (isAiConsentRefusal(resp.status, data)) {
                msg = getMessages().services.agent.aiNotAllowed;
            }
            msg = dailyLimitRefusal(resp.status, data) ?? msg;
            if (isMonthlyLimitRefusal(resp.status, data)) {
                msg = getMessages().services.agent.monthlyLimit;
            }
            if (isOutOfCreditsRefusal(resp.status, data)) {
                msg = getMessages().services.agent.outOfCredits;
            }
        } catch {
            // ignore
        }
        throw new Error(msg);
    }
    return (await resp.json()) as ThreadSummaryResponse;
}

// ---------------------------------------------------------------------------
// The conversation about one task or milestone (MIP-1057, genos-api #874).
//
//   GET /agent/task-session/?team_id=<id>&task_id=<id>
//
// Restores the person's newest conversation about the task when its Ask is opened again: no model
// call, no quota, nothing written, so it is safe on every open. `turns` has the shape of
// `GET /agent/sessions/<id>/`'s `turns`. Only the caller's own sessions are ever returned.
//
//   200 {agent_session_id: <uuid>|null, turns: [...]}   null / [] when they never asked about it, and
//                                                       for EVERY task while the server flag
//                                                       `AGENT_PARITY_TOOLS` is off (empty 200)
//   404 {error: "Task not found."}                      ONE answer for no such task, deleted, another
//                                                       team's, not readable by the caller and a team
//                                                       the caller is not in
//   400 {error}                                         `team_id` missing, `task_id` not a positive
//                                                       integer (the client never builds one)
//
// Never throws. A 404 is `gone`, which is a claim about the task, so it is made only for an answer
// that has the platform's `{error}` body: a backend that does not have the route yet answers with
// Django's HTML page or DRF's `{detail}`, and that is a failure to load, not "you cannot open this".
// ---------------------------------------------------------------------------

export type TaskSessionResult =
    | { kind: "ok"; agentSessionId: string | null; turns: AgentSessionTurn[] }
    | { kind: "gone" }
    | { kind: "failed"; message: string };

export async function fetchTaskSession(args: {
    accessToken: string | null;
    teamId: string | null | undefined;
    taskId: number;
    signal?: AbortSignal;
}): Promise<TaskSessionResult> {
    if (!args.accessToken) {
        return { kind: "failed", message: getMessages().services.agent.notSignedIn };
    }
    if (!args.teamId || !isTaskId(args.taskId)) {
        return { kind: "failed", message: getMessages().services.agent.taskSessionLoadFailed };
    }
    let resp: Response;
    try {
        resp = await fetch(
            `${API_BASE}/agent/task-session/?team_id=${encodeURIComponent(args.teamId)}` +
                `&task_id=${encodeURIComponent(String(args.taskId))}`,
            {
                signal: args.signal,
                headers: { Authorization: `Bearer ${args.accessToken}` },
            }
        );
    } catch (err) {
        return {
            kind: "failed",
            message:
                (err as Error)?.name === "AbortError"
                    ? ""
                    : fmt(getMessages().services.agent.networkError, {
                          message: (err as Error)?.message ?? "",
                      }),
        };
    }
    let body: unknown = null;
    try {
        body = await resp.json();
    } catch {
        // Not JSON: handled below by status.
    }
    const record =
        body && typeof body === "object" && !Array.isArray(body)
            ? (body as Record<string, unknown>)
            : null;
    if (resp.status === 404 && typeof record?.error === "string") return { kind: "gone" };
    if (!resp.ok) {
        const message =
            typeof record?.error === "string" && record.error
                ? record.error
                : fmt(getMessages().services.agent.serverReturned, { status: resp.status });
        return { kind: "failed", message };
    }
    if (!record) {
        return { kind: "failed", message: getMessages().services.agent.taskSessionLoadFailed };
    }
    const id = record.agent_session_id;
    return {
        kind: "ok",
        agentSessionId: typeof id === "string" && id ? id : null,
        turns: Array.isArray(record.turns) ? (record.turns as AgentSessionTurn[]) : [],
    };
}

// `search` filters server-side across every question in a session, not
// just the `first_query` the row is labelled with — and across the whole
// retention window rather than the capped recent slice, which is the
// point: the asks worth searching for are usually the ones too old to
// scroll to. Omitted from the URL when blank so browsing stays a plain
// cacheable GET.
//
// `null` when the request FAILED (a non-2xx, a dropped connection, a body that
// isn't JSON), `[]` only when the server answered and there are none. The two
// are different claims: callers keep the list they already show on `null` and
// say "couldn't load" if they have nothing, instead of telling the person they
// have no conversations (MIP-973). Same contract as `fetchAgentSessionDetail`
// and `fetchSharedAnswers`. With no token or team there is nothing to ask, so
// that is `[]` — both callers check before they call.
export async function fetchAgentSessions(args: {
    accessToken: string;
    teamId: string;
    search?: string;
}): Promise<AgentSessionSummary[] | null> {
    if (!args.accessToken || !args.teamId) return [];
    const search = (args.search || "").trim();
    try {
        const resp = await fetch(
            `${API_BASE}/agent/sessions/?team_id=${encodeURIComponent(args.teamId)}` +
                (search ? `&search=${encodeURIComponent(search)}` : ""),
            { headers: { Authorization: `Bearer ${args.accessToken}` } }
        );
        if (!resp.ok) return null;
        const data = (await resp.json()) as { sessions?: AgentSessionSummary[] };
        return data.sessions || [];
    } catch {
        return null;
    }
}

// Pin / unpin one of the caller's own past asks. Both directions are
// idempotent server-side, and re-pinning keeps the original pin time, so
// a double-click can't reshuffle the sidebar. Best-effort like
// `submitAgentFeedback`: returns whether it stuck, never throws, so the
// caller can roll back its optimistic flip.
export async function setAgentSessionPin(args: {
    accessToken: string;
    sessionId: string;
    pinned: boolean;
}): Promise<boolean> {
    if (!args.accessToken || !args.sessionId) return false;
    try {
        const resp = await fetch(
            `${API_BASE}/agent/sessions/${encodeURIComponent(args.sessionId)}/pin/`,
            {
                method: args.pinned ? "POST" : "DELETE",
                headers: { Authorization: `Bearer ${args.accessToken}` },
            }
        );
        return resp.ok;
    } catch {
        return false;
    }
}

export async function fetchAgentSessionDetail(args: {
    accessToken: string;
    teamId: string;
    sessionId: string;
}): Promise<AgentSessionDetail | null> {
    if (!args.accessToken || !args.teamId || !args.sessionId) return null;
    try {
        const resp = await fetch(
            `${API_BASE}/agent/sessions/${encodeURIComponent(args.sessionId)}/?team_id=${encodeURIComponent(args.teamId)}`,
            { headers: { Authorization: `Bearer ${args.accessToken}` } }
        );
        if (!resp.ok) return null;
        return (await resp.json()) as AgentSessionDetail;
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------------------
// "What Genos remembers": delete conversations, list and withdraw the
// answers shared with the team.
//
//   DELETE /agent/sessions/<id>/             one of the caller's conversations
//   DELETE /agent/sessions/?team_id=         ALL of the caller's, in that team
//   GET    /agent/shared-answers/?team_id=   the answers teammates may see
//   DELETE /agent/shared-answers/<run_id>/   stop sharing one answer
//
// Unlike the best-effort helpers above, these return a result the caller
// MUST branch on: a destructive request that silently "worked" (or didn't)
// is worse than none. Each outcome the UI words differently has its own
// `kind`, and nothing here throws.
// ---------------------------------------------------------------------------

export type AgentDeleteResult =
    | { kind: "deleted"; deletedSessions: number; deletedRuns: number }
    // 404: already gone, or never the caller's. Same outcome as success for
    // the list (the row has to go), so callers treat it that way.
    | { kind: "gone" }
    // 409 `run_in_flight`: a conversation is still answering. The server
    // deletes NOTHING in that case (all-or-nothing), so the caller keeps
    // its list and asks the person to wait.
    | { kind: "in_flight" }
    | { kind: "error" };

const readDeleteCounts = async (
    resp: Response
): Promise<{ deletedSessions: number; deletedRuns: number }> => {
    try {
        const data = (await resp.json()) as {
            deleted_sessions?: number;
            deleted_runs?: number;
        };
        return {
            deletedSessions: Number(data.deleted_sessions) || 0,
            deletedRuns: Number(data.deleted_runs) || 0,
        };
    } catch {
        return { deletedSessions: 0, deletedRuns: 0 };
    }
};

const classifyDelete = async (resp: Response): Promise<AgentDeleteResult> => {
    if (resp.ok) return { kind: "deleted", ...(await readDeleteCounts(resp)) };
    if (resp.status === 404) return { kind: "gone" };
    if (resp.status === 409) return { kind: "in_flight" };
    return { kind: "error" };
};

// Permanently delete one of the caller's own conversations: the session,
// all of its turns, and the copies Genos recalls them from.
export async function deleteAgentSession(args: {
    accessToken: string;
    sessionId: string;
}): Promise<AgentDeleteResult> {
    if (!args.accessToken || !args.sessionId) return { kind: "error" };
    try {
        const resp = await fetch(
            `${API_BASE}/agent/sessions/${encodeURIComponent(args.sessionId)}/`,
            { method: "DELETE", headers: { Authorization: `Bearer ${args.accessToken}` } }
        );
        return await classifyDelete(resp);
    } catch {
        return { kind: "error" };
    }
}

// Permanently delete ALL of the caller's conversations in one team,
// including ones the History list doesn't show (older than its cap, hidden
// by the plan's history window, or started from a thread or note). The team
// is required by the server and deliberately never defaulted: a delete-all
// that quietly reached into the person's other teams would be the worst way
// to get this wrong.
export async function deleteAllAgentSessions(args: {
    accessToken: string;
    teamId: string;
}): Promise<AgentDeleteResult> {
    if (!args.accessToken || !args.teamId) return { kind: "error" };
    try {
        const resp = await fetch(
            `${API_BASE}/agent/sessions/?team_id=${encodeURIComponent(args.teamId)}`,
            { method: "DELETE", headers: { Authorization: `Bearer ${args.accessToken}` } }
        );
        return await classifyDelete(resp);
    } catch {
        return { kind: "error" };
    }
}

// One answer the caller currently has shared with teammates. `audience_size`
// counts the people who could be shown it, the caller included, so 1 means
// only them. `session_id` is null for a standalone ask.
export interface SharedAnswer {
    run_id: string;
    session_id: string | null;
    team_id: string;
    question: string;
    answer_snippet: string;
    started_at: string;
    audience_size: number;
}

export interface SharedAnswersResponse {
    // The account-wide preference; when false the server sends no answers.
    share_answers_with_team: boolean;
    answers: SharedAnswer[];
    // True when the list was cut short (the server returns at most 50 and
    // only audits a bounded number of candidates).
    has_more: boolean;
}

// `null` on any failure, so the caller can tell "couldn't load" from "nothing
// shared" and say so — an empty list that is really an outage would read as
// "your answers are not shared", which is exactly the claim this page makes.
export async function fetchSharedAnswers(args: {
    accessToken: string;
    teamId: string;
}): Promise<SharedAnswersResponse | null> {
    if (!args.accessToken || !args.teamId) return null;
    try {
        // Always team-scoped: omitting `team_id` returns every team's, which
        // would show another team's answers in this team's shell.
        const resp = await fetch(
            `${API_BASE}/agent/shared-answers/?team_id=${encodeURIComponent(args.teamId)}`,
            { headers: { Authorization: `Bearer ${args.accessToken}` } }
        );
        if (!resp.ok) return null;
        const data = (await resp.json()) as Partial<SharedAnswersResponse>;
        return {
            share_answers_with_team: data.share_answers_with_team !== false,
            answers: Array.isArray(data.answers) ? data.answers : [],
            has_more: Boolean(data.has_more),
        };
    } catch {
        return null;
    }
}

export type WithdrawSharedAnswerResult =
    | { kind: "withdrawn" }
    // 404: missing or not the caller's. The row has to go either way.
    | { kind: "gone" }
    | { kind: "error" };

// Stop sharing ONE answer. One-way on the server: the conversation stays,
// but that answer is never collected for the team again.
export async function withdrawSharedAnswer(args: {
    accessToken: string;
    runId: string;
}): Promise<WithdrawSharedAnswerResult> {
    if (!args.accessToken || !args.runId) return { kind: "error" };
    try {
        const resp = await fetch(
            `${API_BASE}/agent/shared-answers/${encodeURIComponent(args.runId)}/`,
            { method: "DELETE", headers: { Authorization: `Bearer ${args.accessToken}` } }
        );
        if (resp.ok) return { kind: "withdrawn" };
        if (resp.status === 404) return { kind: "gone" };
        return { kind: "error" };
    } catch {
        return { kind: "error" };
    }
}

// F1 — record 👍/👎 on an answer (SPOTLIGHT_QUALITY_ARCHITECTURE.md §Q0).
// `rating`: 1 = up, -1 = down, 0 = cleared. Best-effort: returns true on a
// 2xx, false otherwise; never throws (feedback must not break the UI).
export async function submitAgentFeedback(args: {
    runId: string;
    rating: number;
    accessToken: string;
    comment?: string;
}): Promise<boolean> {
    try {
        const resp = await fetch(
            `${API_BASE}/agent/runs/${encodeURIComponent(args.runId)}/feedback/`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${args.accessToken}`,
                },
                body: JSON.stringify({ rating: args.rating, comment: args.comment ?? "" }),
            }
        );
        return resp.ok;
    } catch {
        return false;
    }
}

export async function askAgentStream(args: AskAgentArgs): Promise<void> {
    if (!args.accessToken) {
        args.onError(getMessages().services.agent.notSignedIn);
        return;
    }
    // A blank selection is no selection, and its source goes with it (the server ignores a
    // `selected_from` without text).
    const selectedText = clipSelectionText(args.selectedText ?? "").text;
    const taskSent = isTaskId(args.taskContext?.taskId);
    await runNdjsonStream(
        `${API_BASE}/agent/ask/`,
        {
            query: args.query,
            team_id: args.teamId,
            ...(args.mentions?.length ? { mentions: args.mentions } : {}),
            // A skill run with `/name` (MIP-2042): the server resolves and checks it before anything is
            // spent, and ignores the field while its switch is off.
            ...(args.skill ? { skill: args.skill } : {}),
            ...(selectedText
                ? {
                      selected_text: selectedText,
                      ...(args.selectedFrom ? { selected_from: args.selectedFrom } : {}),
                      ...(args.selectedFrom && args.selectedBlocks?.length
                          ? { selected_blocks: args.selectedBlocks }
                          : {}),
                  }
                : {}),
            ...(args.sessionId ? { session_id: args.sessionId } : {}),
            ...(args.threadContext
                ? {
                      thread_context: {
                          chat_type: args.threadContext.chatType,
                          chat_id: args.threadContext.chatId,
                          thread_id: args.threadContext.threadId,
                      },
                  }
                : {}),
            ...(args.noteContext
                ? {
                      note_context: {
                          note_type: args.noteContext.noteType,
                          note_id: args.noteContext.noteId,
                      },
                  }
                : {}),
            // Only for a real task id: the server answers anything else with a 400 before it spends
            // anything, and a body built from nothing is no better than no scope at all.
            ...(taskSent && args.taskContext
                ? { task_context: { task_id: args.taskContext.taskId } }
                : {}),
            ...(args.newConversation ? { new_conversation: true } : {}),
            ...(args.resume ? { resume: true } : {}),
            // The active UI locale so the agent answers in the user's
            // language (GENOS_CAPABILITY_ROADMAP §3.4). Read from the shared
            // resolver (localStorage → navigator → "en"), which `setLocale`
            // keeps current, so it always reflects the live language even
            // after an in-session switch. Sent every time; the backend maps
            // it to a "reply in {language}" directive and no-ops on "en".
            locale: resolveInitialLocale(),
        },
        args.accessToken,
        args.signal,
        args,
        undefined,
        // The 404 of an ask about a task (MIP-1057): gone for good, so say so once, in our own words.
        taskSent ? () => args.onTaskNotFound?.() : undefined,
        args.onSkillNeedsConfirmation,
        () => trackProductEvent(ANALYTICS_EVENTS.SPOTLIGHT_ASKED)
    );
}

export async function decideAgent(args: DecideAgentArgs): Promise<void> {
    if (!args.accessToken) {
        args.onError(getMessages().services.agent.notSignedIn);
        return;
    }
    // Edits ride only on an approve, and only when there is something in them:
    // the server treats an absent / null / `{}` patch as a plain approve, and a
    // reject that carries one as a 400 that consumes nothing.
    const edits =
        args.decision === "approve" && args.editedArgs && Object.keys(args.editedArgs).length > 0
            ? args.editedArgs
            : undefined;
    // A reason rides only on a reject (the server answers 400 to one on an
    // approve), and an empty one is left off the wire.
    const reason = args.decision === "reject" ? cleanRejectReason(args.reason) : "";
    await runNdjsonStream(
        `${API_BASE}/agent/decide/`,
        {
            run_id: args.runId,
            approval_token: args.approvalToken,
            decision: args.decision,
            ...(edits ? { edited_args: edits } : {}),
            ...(reason ? { reason } : {}),
        },
        args.accessToken,
        args.signal,
        args,
        args.onEditsRejected
    );
}

// `undo` of a result event, only when it is whole: a real step id and a date.
// Anything else (a field from a newer backend, a null) is no Undo at all, never
// a control that cannot work.
const asUndoRef = (raw: unknown): ToolResultUndoRef | undefined => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
    const { step_id, available_until } = raw as Record<string, unknown>;
    if (typeof step_id !== "number" || !Number.isFinite(step_id)) return undefined;
    if (typeof available_until !== "string" || !available_until) return undefined;
    return { step_id, available_until };
};

// ---------------------------------------------------------------------------
// Undo an approved write.
//
//   POST /agent/runs/<run_id>/steps/<step_id>/undo/     (genos-api `undo_apply.py`)
//
// No body, and nothing in it is the person's to choose: the click is the
// authorization. A plain JSON POST like the feedback call, with the same bearer
// token the other agent calls use (none of them refreshes a token, and neither
// does this: the caller holds the live one).
//
// Never throws. The answer is either `undone` or a `refused` one that names why
// in a code the card has a sentence for. A refusal changes NOTHING on the server.
// ---------------------------------------------------------------------------

/** A field undo reports it did not put back, because someone changed it after
 * the write. `field` is a column name (`status`, `due_date`, ...) or `body`. */
export interface UndoSkippedField {
    field: string;
    reason: string;
}

/** What the undo touched. `note_type` is the note FAMILY, as on a note ref.
 * `comment` is what undoing `add_comment` reports (it deleted the comment). */
export type UndoEntity =
    | { kind: "task"; task_id: number; project_id: number | null; display_id: string }
    | {
          kind: "note";
          note_type: "personal" | "task" | "chat";
          note_id: number;
          title: string;
      }
    | {
          kind: "comment";
          task_id: number;
          project_id: number | null;
          display_id: string;
          comment_id: number;
      };

export interface UndoAnswer {
    run_id: string;
    step_id: number;
    tool_name: string;
    undone_at: string;
    // `restored`: put back as it was, re-read it. `deleted`: what the agent made
    // is gone, close it and drop it.
    action: "restored" | "deleted";
    // Column names put back (`title`, `status`, `priority`, `effort_level`,
    // `due_date`, `start_date`, `tags`, `body`); empty for a delete.
    restored: string[];
    skipped: UndoSkippedField[];
    // Null for a kind this client does not know: nothing is refreshed for it.
    entity: UndoEntity | null;
    // The server's English sentence: a fallback, people read localized copy.
    summary: string;
    // A note edit only: whether the live editor was handed the restored text
    // (`sent`, `failed`, `skipped`, `deferred`).
    live_editor?: string;
}

/** Why an undo was not done. The first seven are the server's own `code`; the
 * rest are decided here from the transport. */
export type UndoRefusalCode =
    | "not_found"
    | "not_undoable"
    | "already_undone"
    | "changed_since"
    | "expired"
    | "permission_lost"
    | "archived"
    | "throttled"
    | "unauthorized"
    | "network"
    | "server"
    | "unknown";

export interface UndoRefusal {
    code: UndoRefusalCode;
    status: number;
    // The server's sentence (`error`, or DRF's `detail` on a throttle). English.
    message: string | null;
    // `changed_since` of `update_task` lists what had changed.
    skipped: UndoSkippedField[];
    // `changed_since` of a note may say why.
    detail: string | null;
    // Whether trying again can help: only where the cause is not the state of
    // the workspace (a dropped connection, a 5xx, the throttle, a token).
    retryable: boolean;
}

export type UndoResult =
    | { kind: "undone"; answer: UndoAnswer }
    | { kind: "refused"; refusal: UndoRefusal };

const SERVER_UNDO_CODES: ReadonlySet<string> = new Set([
    "not_found",
    "not_undoable",
    "already_undone",
    "changed_since",
    "expired",
    "permission_lost",
    "archived",
]);

const asSkipped = (raw: unknown): UndoSkippedField[] =>
    Array.isArray(raw)
        ? raw.flatMap((item) => {
              if (!item || typeof item !== "object") return [];
              const { field, reason } = item as Record<string, unknown>;
              return typeof field === "string"
                  ? [{ field, reason: typeof reason === "string" ? reason : "changed_since" }]
                  : [];
          })
        : [];

const asNumber = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? v : null;

const asUndoEntity = (raw: unknown): UndoEntity | null => {
    if (!raw || typeof raw !== "object") return null;
    const e = raw as Record<string, unknown>;
    if (e.kind === "task" || e.kind === "comment") {
        const taskId = asNumber(e.task_id);
        if (taskId === null) return null;
        const base = {
            task_id: taskId,
            project_id: asNumber(e.project_id),
            display_id: typeof e.display_id === "string" ? e.display_id : "",
        };
        if (e.kind === "task") return { kind: "task", ...base };
        const commentId = asNumber(e.comment_id);
        return commentId === null ? null : { kind: "comment", ...base, comment_id: commentId };
    }
    if (e.kind === "note") {
        const noteId = asNumber(e.note_id);
        const family = e.note_type;
        if (noteId === null || (family !== "personal" && family !== "task" && family !== "chat")) {
            return null;
        }
        return {
            kind: "note",
            note_type: family,
            note_id: noteId,
            title: typeof e.title === "string" ? e.title : "",
        };
    }
    return null;
};

const asUndoAnswer = (raw: unknown, fallbackStepId: number): UndoAnswer | null => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const d = raw as Record<string, unknown>;
    if (d.action !== "restored" && d.action !== "deleted") return null;
    return {
        run_id: typeof d.run_id === "string" ? d.run_id : "",
        step_id: asNumber(d.step_id) ?? fallbackStepId,
        tool_name: typeof d.tool_name === "string" ? d.tool_name : "",
        undone_at: typeof d.undone_at === "string" ? d.undone_at : new Date().toISOString(),
        action: d.action,
        restored: Array.isArray(d.restored)
            ? d.restored.filter((f): f is string => typeof f === "string")
            : [],
        skipped: asSkipped(d.skipped),
        entity: asUndoEntity(d.entity),
        summary: typeof d.summary === "string" ? d.summary : "",
        ...(typeof d.live_editor === "string" ? { live_editor: d.live_editor } : {}),
    };
};

const refusal = (
    code: UndoRefusalCode,
    status: number,
    extra: Partial<Omit<UndoRefusal, "code" | "status">> = {}
): UndoResult => ({
    kind: "refused",
    refusal: {
        code,
        status,
        message: null,
        skipped: [],
        detail: null,
        retryable:
            code === "network" ||
            code === "server" ||
            code === "throttled" ||
            code === "unauthorized",
        ...extra,
    },
});

export async function undoAgentStep(args: {
    runId: string;
    stepId: number;
    accessToken: string | null;
    signal?: AbortSignal;
}): Promise<UndoResult> {
    if (!args.accessToken) return refusal("unauthorized", 0, { retryable: false });
    let resp: Response;
    try {
        resp = await fetch(
            `${API_BASE}/agent/runs/${encodeURIComponent(args.runId)}/steps/${encodeURIComponent(
                String(args.stepId)
            )}/undo/`,
            {
                method: "POST",
                signal: args.signal,
                headers: { Authorization: `Bearer ${args.accessToken}` },
            }
        );
    } catch {
        return refusal("network", 0);
    }

    let data: unknown = null;
    try {
        data = await resp.json();
    } catch {
        // An HTML 404 from an older backend, a gateway page: no body to read.
    }

    if (resp.ok) {
        const answer = asUndoAnswer(data, args.stepId);
        // A 2xx that is not an undo answer did not undo what we can name: say so
        // rather than claim it did.
        return answer ? { kind: "undone", answer } : refusal("unknown", resp.status);
    }

    const body = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    const message =
        typeof body.error === "string"
            ? body.error
            : typeof body.detail === "string"
              ? body.detail
              : null;
    const extra = {
        message,
        skipped: asSkipped(body.skipped),
        detail: typeof body.detail === "string" ? body.detail : null,
    };
    // A DRF throttle is `{detail}` with no code; 401 is the token.
    if (resp.status === 429) return refusal("throttled", 429, extra);
    if (resp.status === 401) return refusal("unauthorized", 401, extra);
    if (resp.status >= 500) return refusal("server", resp.status, extra);
    const code = typeof body.code === "string" ? body.code : "";
    if (SERVER_UNDO_CODES.has(code)) {
        return refusal(code as UndoRefusalCode, resp.status, extra);
    }
    // No (known) code: the status is all there is. A 404 is "not found" even from
    // a backend that has no such route.
    return refusal(resp.status === 404 ? "not_found" : "unknown", resp.status, extra);
}

// `field_errors` as the card can use it: an object of `{path: sentence}`.
// Entries that are not text are dropped; no object at all (not a 422 from the
// edit check) is null, so the caller treats the response as any other failure.
const asFieldErrors = (raw: unknown): Record<string, string> | null => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const out: Record<string, string> = {};
    for (const [path, message] of Object.entries(raw)) {
        if (typeof message === "string") out[path] = message;
    }
    return out;
};

/** A monthly spend limit is reached (429 `{category: "ai_monthly_limit"}`, MIP-2363): the server's
 *  sentence is English only, so ours is shown, with nothing to buy (buying would not lift it). */
const isMonthlyLimitRefusal = (status: number, data: unknown): boolean =>
    status === 429 && (data as { category?: unknown } | null)?.category === "ai_monthly_limit";

/** The AI credits are used up (429 `{category: "ai_credits"}`): the server's sentence is English
 *  only, so ours is shown. */
const isOutOfCreditsRefusal = (status: number, data: unknown): boolean =>
    status === 429 && (data as { category?: unknown } | null)?.category === "ai_credits";

/** AI paused for the account this month (429 `{category: "cost_ceiling"}`) or unavailable for the
 *  moment (503 `{category: "service_unavailable"}`): the server's sentence is English only, so ours
 *  is shown. `null` for any other answer. */
const pausedRefusal = (status: number, data: unknown): string | null => {
    const category = (data as { category?: unknown } | null)?.category;
    const m = getMessages().services.agent;
    if (status === 429 && category === "cost_ceiling") return m.costPaused;
    if (status === 503 && category === "service_unavailable") return m.temporarilyUnavailable;
    return null;
};

/** A daily AI limit refuses the request (429): the server's sentence is English only, so ours is
 *  shown. `null` for any other answer, and for a body without what the sentence names. */
const dailyLimitRefusal = (status: number, data: unknown): string | null => {
    if (status !== 429) return null;
    const body = (data ?? {}) as Record<string, unknown>;
    const m = getMessages().services.agent;
    const { category, limit } = body;
    if (category === "demo_limit") return m.demoDailyLimit;
    if (category === "rate_limit") return m.unusualDailyUse;
    if (typeof limit !== "number" || (category !== "llm_ask" && category !== "model")) return null;
    // Each of these sentences says to upgrade, which the store app never does.
    if (!canBuyHere()) return getMessages().app.snackbar.limitReachedInApp;
    if (category === "llm_ask") return fmt(m.dailyAskLimit, { limit });
    const effort = { low: m.effortLow, medium: m.effortMedium, high: m.effortHigh }[
        String(body.effort)
    ];
    if (effort) return fmt(m.dailyEffortLimit, { limit, effort });
    // The body carries the model's id; its name is in the server's sentence.
    const named = /^You've used all \d+ (.+) asks for today\./.exec(String(body.error));
    const model = named?.[1] ?? (typeof body.model === "string" ? body.model : "");
    return model ? fmt(m.dailyModelLimit, { limit, model }) : null;
};

/** True for the turn error `runNdjsonStream` files when the AI credits are used up: the turn then
 *  shows the buy / upgrade actions. Compared by text, because a turn error is a plain string. */
export const isOutOfCreditsError = (message: string | null | undefined): boolean =>
    Boolean(message) && message === getMessages().services.agent.outOfCredits;

// Shared NDJSON consumer. Used by both /ask/ and /decide/ — the wire
// protocol is identical, only the request body differs.
async function runNdjsonStream(
    url: string,
    body: unknown,
    accessToken: string,
    signal: AbortSignal | undefined,
    handlers: BaseStreamHandlers,
    onEditsRejected?: (rejection: EditsRejected) => void,
    // Set only by an ask that carried a `task_context`: its 404 means the task cannot be opened.
    onTaskNotFound?: () => void,
    // Set only by an ask: a 409 `skill_needs_confirmation` goes here instead of `handlers.onError`.
    onSkillNeedsConfirmation?: (info: SkillNeedsConfirmation) => void,
    // The server took the request and is about to answer it.
    onAccepted?: () => void
): Promise<void> {
    let resp: Response;
    try {
        resp = await fetchAskingFirst(url, {
            method: "POST",
            signal,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(body),
        });
    } catch (err) {
        // AbortError is expected when the user closes the overlay /
        // types a new query; silently swallow it.
        if ((err as Error).name === "AbortError") return;
        handlers.onError(
            fmt(getMessages().services.agent.networkError, { message: (err as Error).message })
        );
        return;
    }

    if (!resp.ok) {
        let message = fmt(getMessages().services.agent.serverReturned, { status: resp.status });
        let fieldErrors: Record<string, string> | null = null;
        // The answer has the platform's own `{error: "..."}` body (not Django's page, not DRF's
        // `{detail}`): only the API this client was built for answers like that.
        let platformError = false;
        let outOfCredits = false;
        let needsConfirmation: SkillNeedsConfirmation | null = null;
        // A skill that is not installed (MIP-2589): our own sentence, with the way to install it.
        let skillList: SkillsList | null = null;
        try {
            const data = await resp.json();
            if (data?.error) message = data.error;
            if (resp.status === 409) needsConfirmation = asSkillNeedsConfirmation(data);
            // The AI credit gate (429 `{category: "ai_credits"}`): the turn ends in a sentence of ours
            // with "Buy credits" / "Upgrade plan" next to it, never a dead end (MIP-1969).
            // /decide/ on a card that waited too long (MIP-2613): the same sentence the history shows.
            if (resp.status === 410 && data?.code === "approval_expired") {
                message = getMessages().spotlight.states.approvalExpired;
            }
            outOfCredits = isOutOfCreditsRefusal(resp.status, data);
            if (isMonthlyLimitRefusal(resp.status, data)) {
                message = getMessages().services.agent.monthlyLimit;
            }
            message = dailyLimitRefusal(resp.status, data) ?? message;
            message = pausedRefusal(resp.status, data) ?? message;
            platformError = typeof data?.error === "string";
            if (isAiConsentRefusal(resp.status, data)) {
                message = getMessages().services.agent.aiNotAllowed;
            }
            if (data?.code === "install_required" && typeof data.slug === "string") {
                skillList = asSkillsList(data.where);
                if (skillList) {
                    const m = getMessages().services.agent;
                    message = fmt(
                        skillList === "hub" ? m.skillInstallFromHub : m.skillInstallFromTeam,
                        { name: data.slug }
                    );
                }
            }
            // /decide/ answers 422 `{error, field_errors}` when the person's
            // edits cannot be applied. Plain JSON, not an NDJSON stream, and
            // not a failed run: hand it to the caller, who restores the card.
            if (resp.status === 422) fieldErrors = asFieldErrors(data?.field_errors);
        } catch {
            try {
                const txt = await resp.text();
                if (txt) message = txt.slice(0, 200);
            } catch {
                // ignore
            }
        }
        if (fieldErrors && onEditsRejected) {
            onEditsRejected({ message, fieldErrors });
            return;
        }
        // A skill the person must confirm first (MIP-2192): not an error, nothing ran.
        if (needsConfirmation && onSkillNeedsConfirmation) {
            onSkillNeedsConfirmation(needsConfirmation);
            return;
        }
        // The task this ask was about cannot be opened (deleted, access lost, never there: one
        // answer). Tell the host, then end the turn in a sentence of ours rather than the server's
        // English one. Any other status (a 400 for a malformed `task_context`, a 5xx) is an
        // ordinary failure and keeps the server's own words, and so is a 404 that is not the
        // platform's `{error}` (a backend with no such route yet, a proxy in a deploy window): that
        // says nothing about the task, and "gone" is a claim about the task (as in `fetchTaskSession`).
        if (resp.status === 404 && platformError && onTaskNotFound) {
            onTaskNotFound();
            handlers.onError(getMessages().services.agent.taskNotFound);
            return;
        }
        if (outOfCredits) {
            handlers.onError(getMessages().services.agent.outOfCredits);
            return;
        }
        if (skillList) handlers.onError(message, { skillList });
        else handlers.onError(message);
        return;
    }

    onAccepted?.();
    const sessionId = resp.headers?.get("X-Genos-Session");
    if (sessionId) handlers.onSession?.(sessionId);

    const reader = resp.body?.getReader();
    if (!reader) {
        handlers.onError(getMessages().services.agent.streamNoBody);
        return;
    }
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let streamClosedCleanly = false;

    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            let nl = buffer.indexOf("\n");
            while (nl !== -1) {
                const line = buffer.slice(0, nl).trim();
                buffer = buffer.slice(nl + 1);
                if (line) {
                    if (!streamClosedCleanly) {
                        streamClosedCleanly = dispatchLine(line, handlers);
                    }
                }
                nl = buffer.indexOf("\n");
            }
        }
        const tail = buffer.trim();
        if (tail && !streamClosedCleanly) {
            streamClosedCleanly = dispatchLine(tail, handlers);
        }
    } catch (err) {
        // AbortError is expected when the user cancels or closes the
        // overlay; silently swallow it — the hook's onCancel already
        // cleans up the streaming state manually.
        if ((err as Error).name === "AbortError") return;
        handlers.onError(
            fmt(getMessages().services.agent.streamInterrupted, {
                message: (err as Error).message,
            })
        );
        return;
    } finally {
        try {
            reader.releaseLock();
        } catch {
            // ignore
        }
    }

    // If the server closed the connection without any terminal event
    // (e.g. mid-stream server crash, network drop), surface an error
    // so the hook's `onError` handler runs and clears the `isStreaming`
    // flag. Without this the UI would show "streaming…" forever.
    // `done`, `error`, and `tool_call_pending_approval` are all
    // legitimate stream-closing events — none of them should trip this.
    if (!streamClosedCleanly) {
        handlers.onError(getMessages().services.agent.streamEndedUnexpectedly);
    }
}

// Returns true when the line is a terminal event the backend uses to
// close the stream: `done` (clean finish), `error` (backend reported
// failure), or `tool_call_pending_approval` (paused, awaiting /decide/).
// Caller uses this to distinguish an intentional close from a dropped
// connection.
function dispatchLine(line: string, h: BaseStreamHandlers): boolean {
    let evt: AgentEvent;
    try {
        evt = JSON.parse(line) as AgentEvent;
    } catch {
        h.onError(
            fmt(getMessages().services.agent.malformedNdjsonLine, { line: line.slice(0, 120) })
        );
        return false;
    }
    switch (evt.type) {
        case "sources":
            h.onSources(evt.sources || []);
            return false;
        case "answer_delta":
            if (evt.text) h.onDelta(evt.text);
            return false;
        case "done": {
            // The fourth argument only when there is something in it, so a stream that
            // dropped nothing calls `onDone` exactly as before.
            const dropped = asDroppedReferences(evt.dropped_references);
            if (dropped) h.onDone(evt.session_id, evt.run_id, evt.elapsed_ms, dropped);
            else h.onDone(evt.session_id, evt.run_id, evt.elapsed_ms);
            return true; // terminal: clean finish
        }
        case "error":
            h.onError(evt.message || getMessages().services.agent.unknownError);
            return true; // terminal: backend already reported the failure
        case "tool_call_start":
            h.onToolStart?.({
                step: evt.step,
                tool_name: evt.tool_name,
                arguments: evt.arguments,
            });
            return false;
        case "tool_call_result":
            h.onToolResult?.({
                step: evt.step,
                tool_name: evt.tool_name,
                summary: evt.summary,
                edited: evt.edited,
                edited_arguments: evt.edited_arguments,
                note: evt.note,
                note_folder: evt.note_folder,
                duration_ms: evt.duration_ms,
                project: evt.project,
                task_attachment: evt.task_attachment,
                milestone_change: evt.milestone_change,
                calendar_event: evt.calendar_event,
                undo: asUndoRef(evt.undo),
            });
            return false;
        case "tool_call_error":
            h.onToolError?.({
                step: evt.step,
                tool_name: evt.tool_name,
                error: evt.error,
                ...(typeof evt.error_code === "string" ? { error_code: evt.error_code } : {}),
                ...(typeof evt.refusal_code === "string"
                    ? { refusal_code: evt.refusal_code }
                    : {}),
                duration_ms: evt.duration_ms,
            });
            return false;
        case "tool_call_pending_approval": {
            const card: PendingApprovalPayload = {
                step: evt.step,
                tool_name: evt.tool_name,
                arguments: evt.arguments,
                editable: evt.editable,
                // Only a real boolean is a claim; only a `false` has a reason.
                ...(typeof evt.undoable === "boolean" ? { undoable: evt.undoable } : {}),
                ...(evt.undoable === false && typeof evt.undo_reason === "string"
                    ? { undo_reason: evt.undo_reason }
                    : {}),
                ...(evt.chat ? { chat: evt.chat } : {}),
                approval_token: evt.approval_token,
                run_id: evt.run_id,
            };
            // What the ask could not use rides the card's event too (MIP-1585): a second argument
            // only when there is something in it, so a card without the field is called as before.
            const dropped = asDroppedReferences(evt.dropped_references);
            if (dropped) h.onPendingApproval?.(card, dropped);
            else h.onPendingApproval?.(card);
            return true; // terminal: stream pauses here until /decide/
        }
    }
    return false;
}
