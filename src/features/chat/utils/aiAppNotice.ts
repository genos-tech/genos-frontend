/**
 * "Your AI app did X" notices (MIP-1432).
 *
 * The API stores FACTS in the activity's `meta` (verb, kind, count, status,
 * items) and never a sentence, so each member reads the row in their own
 * language. This file parses those facts and words them.
 */

import type { AiAppNotice, AiAppNoticeItem } from "../../../types/chat";
import { parseViaApp, type ViaApp } from "../../tasks/utils/viaSource";

/** The switch a notice answers to, by what happened to what. Mirrors `ACTIONS` in genos-api's
 *  `services/ai_app_switches.py`; the registry (`categories.ts`) has an entry for each. */
const ACTION_CATEGORY: Record<string, string> = {
    "created:task": "ai_app_task_created",
    "status:task": "ai_app_task_status",
    "commented:comment": "ai_app_task_commented",
    "commented:note": "ai_app_note_commented",
    "deleted:comment": "ai_app_comment_deleted",
    "deleted:task": "ai_app_task_deleted",
    "created:milestone": "ai_app_milestone_created",
    "status:milestone": "ai_app_milestone_status",
    "deleted:milestone": "ai_app_milestone_deleted",
    "created:note": "ai_app_note_created",
    "edited:note": "ai_app_note_edited",
    "deleted:note": "ai_app_note_deleted",
    "created:todo": "ai_app_todo_created",
    "deleted:todo": "ai_app_todo_deleted",
    // The risky kinds that are not a write of an item (MIP-2063): all on by default.
    "sharing:note": "ai_app_note_sharing",
    "members:project": "ai_app_project_members",
    "refused:burst": "ai_app_refusal_burst",
    "connected:app": "ai_app_app_connected",
};

/** An action no rule names answers to the group's lead entry (the master alone). A BULK change
 *  (10+ items at once, `meta.bulk`, MIP-2009) is alerted whatever its action's switch default is:
 *  the API only makes the row when the member did not switch that action off, so the toast answers to the
 *  group master alone. */
export const aiAppCategory = (verb: string, kind: string, bulk = false): string =>
    bulk ? "ai_apps" : (ACTION_CATEGORY[`${verb}:${kind}`] ?? "ai_apps");

/** Activity `surface_type` of an AI-app notice (mirrors SURFACE_AI_APP in genos-api). */
export const AI_APP_SURFACE = 10;

export interface AiAppStrings {
    withApp: string;
    createdTask: string;
    createdTasks: string;
    createdMilestone: string;
    createdMilestoneWithTasks: string;
    createdNote: string;
    editedNote: string;
    createdTodo: string;
    statusTask: string;
    statusTasks: string;
    statusTasksMixed: string;
    statusMilestone: string;
    commented: string;
    commentedNote: string;
    deletedComment: string;
    deletedTask: string;
    deletedNote: string;
    deletedMilestone: string;
    deletedTodo: string;
    sharedNote: string;
    unsharedNote: string;
    projectMemberAdded: string;
    projectMemberRole: string;
    projectMemberRemoved: string;
    refusalBurst: string;
    appConnected: string;
    apiKeyCreated: string;
    keyLeaked: string;
    fallback: string;
    moreItems: string;
}

const fill = (template: string, values: Record<string, string | number>): string =>
    template.replace(/\{(\w+)\}/g, (m, key: string) => (key in values ? String(values[key]) : m));

const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

/**
 * `meta.appFamily` (MIP-1571): only the exact family strings count. A spoof such as
 * "Claude " or "claude-evil", a different case, a number or an object is no family, so
 * the row keeps its robot icon.
 */
const parseFamily = (value: unknown): ViaApp | undefined => parseViaApp(value) ?? undefined;

/** `url` when it is an in-app path we may navigate to, else null. The API hands over a path
 *  ("/workspace/..."), never a full URL; anything else (empty, "https://...", a protocol-relative
 *  "//host") is not followed. Shared by the Activity row and the toast (MIP-1657), so the two
 *  open the same place. */
export const inAppPath = (url: string | null | undefined): string | null =>
    typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : null;

/** Read the producer's `meta` defensively: a malformed row must still render. */
export function parseAiAppNotice(meta: Record<string, unknown>): AiAppNotice {
    const items: AiAppNoticeItem[] = Array.isArray(meta.items)
        ? (meta.items as unknown[])
              .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
              .map((i) => ({
                  kind: str(i.kind),
                  id: typeof i.id === "number" || typeof i.id === "string" ? i.id : null,
                  displayId: str(i.displayId) ?? null,
                  title: str(i.title) ?? null,
                  url: str(i.url) ?? null,
                  projectId: typeof i.projectId === "number" ? i.projectId : null,
                  taskId: typeof i.taskId === "number" ? i.taskId : null,
                  commentId: typeof i.commentId === "number" ? i.commentId : null,
                  localDate: str(i.localDate) ?? null,
              }))
        : [];
    const count = typeof meta.count === "number" && meta.count > 0 ? meta.count : 1;
    const appFamily = parseFamily(meta.appFamily);
    return {
        app: str(meta.app) ?? "AI",
        ...(appFamily ? { appFamily } : {}),
        verb: str(meta.verb) ?? "",
        kind: str(meta.kind) ?? "",
        count,
        ...(meta.bulk === true ? { bulk: true } : {}),
        status: str(meta.status),
        action: str(meta.action),
        taskCount: typeof meta.taskCount === "number" ? meta.taskCount : undefined,
        url: str(meta.url) ?? "",
        items,
    };
}

/** What a notice opens in the app's preview modal (MIP-1755): a link the modal understands, or
 *  the whole to-do list, which has no link. */
export type AiAppModalTarget = { href: string } | { todoList: true };

/**
 * Where a click on a notice opens it in place. Null when the modal has nothing to show: a deleted
 * note or milestone, a project, a connected app, or a notice without the ids to build a link. The
 * row then keeps the path it always had.
 */
export function aiAppModalTarget(notice: AiAppNotice): AiAppModalTarget | null {
    const item = notice.items[0];
    if (!item) return null;
    const { projectId, taskId } = item;
    const taskHref =
        projectId != null && taskId != null
            ? `/workspace/tasks/project/${projectId}/task/${taskId}`
            : null;
    // A deleted item has nothing left to open: the modal would say "unavailable" (MIP-1923). A
    // deleted comment still has its task, a deleted to-do its list, and a deleted task keeps its
    // row.
    if (notice.verb === "deleted") {
        if (notice.kind === "task" || notice.kind === "comment") {
            return taskHref ? { href: taskHref } : null;
        }
        return notice.kind === "todo" ? { todoList: true } : null;
    }
    switch (notice.kind) {
        case "task":
            return taskHref ? { href: taskHref } : null;
        case "comment": {
            // `id` carries the comment's id too, on notices filed before `commentId` was read.
            const commentId = item.commentId ?? (typeof item.id === "number" ? item.id : null);
            if (!taskHref) return null;
            return { href: commentId != null ? `${taskHref}/comment/${commentId}` : taskHref };
        }
        case "milestone":
            return projectId != null && item.id != null
                ? { href: `/workspace/tasks/project/${projectId}/milestone/${item.id}` }
                : null;
        case "note": {
            const url = inAppPath(notice.url);
            return url ? { href: url } : null;
        }
        case "todo": {
            // A notice filed before the day was part of the link opens the whole list.
            const url = inAppPath(item.url);
            return url?.startsWith("/workspace/todo/") ? { href: url } : { todoList: true };
        }
        default:
            return null;
    }
}

/** "QR-12 Fix login" — the id when there is one, then the title. */
export function aiAppItemName(item: AiAppNoticeItem | undefined): string {
    if (!item) return "";
    return [item.displayId, item.title].filter(Boolean).join(" ");
}

/** The notice as a sentence without the app: "created task QR-12 Fix login". */
export function aiAppSentence(notice: AiAppNotice, s: AiAppStrings): string {
    const name = aiAppItemName(notice.items[0]);
    const many = notice.count > 1;
    const status = notice.status ?? "";
    switch (notice.verb) {
        case "created":
            switch (notice.kind) {
                case "task":
                    return many
                        ? fill(s.createdTasks, { count: notice.count })
                        : fill(s.createdTask, { name });
                case "milestone":
                    return notice.taskCount
                        ? fill(s.createdMilestoneWithTasks, {
                              name,
                              taskCount: notice.taskCount,
                          })
                        : fill(s.createdMilestone, { name });
                case "note":
                    return fill(s.createdNote, { name });
                case "todo":
                    return fill(s.createdTodo, { name });
            }
            break;
        case "edited":
            if (notice.kind === "note") return fill(s.editedNote, { name });
            break;
        case "status":
            if (notice.kind === "milestone") return fill(s.statusMilestone, { name, status });
            if (notice.kind === "task") {
                if (many) {
                    return status
                        ? fill(s.statusTasks, { count: notice.count, status })
                        : fill(s.statusTasksMixed, { count: notice.count });
                }
                if (status) return fill(s.statusTask, { name, status });
            }
            break;
        case "commented":
            // A comment thread on a NOTE (MIP-1669); a `comment` kind is a comment on a task.
            if (notice.kind === "note") return fill(s.commentedNote, { name });
            return fill(s.commented, { name: notice.items[0]?.displayId || name });
        case "deleted":
            switch (notice.kind) {
                case "task":
                    return fill(s.deletedTask, { name });
                case "comment":
                    return fill(s.deletedComment, { name: notice.items[0]?.displayId || name });
                case "note":
                    return fill(s.deletedNote, { name });
                case "milestone":
                    return fill(s.deletedMilestone, { name });
                case "todo":
                    return fill(s.deletedTodo, { name });
            }
            break;
        // Who can open a note, who is in a project, a burst of refused calls, a new app or key
        // (MIP-2063). Facts only from the API; `action` says which of the acts it was.
        case "sharing":
            if (notice.kind === "note") {
                return notice.action === "unshare" ? s.unsharedNote : s.sharedNote;
            }
            break;
        case "members":
            if (notice.kind === "project") {
                if (notice.action === "remove") return fill(s.projectMemberRemoved, { name });
                if (notice.action === "set_role") return fill(s.projectMemberRole, { name });
                return fill(s.projectMemberAdded, { name });
            }
            break;
        case "refused":
            if (notice.kind === "burst") return s.refusalBurst;
            break;
        case "connected":
            if (notice.kind === "app") {
                return notice.action === "api_key" ? s.apiKeyCreated : s.appConnected;
            }
            break;
        // GitHub reported one of the member's keys as public, so Genos revoked it (MIP-2271).
        case "revoked":
            if (isLeakedKey(notice)) return s.keyLeaked;
            break;
    }
    return s.fallback;
}

const isLeakedKey = (notice: AiAppNotice): boolean =>
    notice.verb === "revoked" && notice.kind === "app" && notice.action === "leaked_key";

/** "Claude Code created task QR-12 Fix login" — the whole line. The leaked-key notice is a
 *  sentence of its own, with no app in front of it: the key's name is not who did it. */
export function aiAppHeadline(notice: AiAppNotice, s: AiAppStrings): string {
    if (isLeakedKey(notice)) return s.keyLeaked;
    return fill(s.withApp, { app: notice.app, sentence: aiAppSentence(notice, s) });
}
