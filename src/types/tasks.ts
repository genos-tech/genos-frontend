import { PartialBlock } from "@blocknote/core";

import { UserProps } from "./admin";
import { ReactionProps } from "./common";

export type TagColorOption = {
    name: string;
    value: string;
    textColor: string;
};

export type AttachmentFileProps = {
    attachment_id: number;
    file: File;
    file_base64?: string;
    // MEDIA_URL-prefixed path from `getTask?attachments=meta` — the
    // no-base64 response shape. `file` carries the bare storage path
    // (a string, not a File) in that mode; previews compose the
    // absolute media URL from it.
    file_url?: string;
    name?: string;
    type?: string;
};

export type TagListProps = {
    tagName: string;
    tagColor: string;
    tagTextColor: string;
};

// ── Per-project custom task fields ─────────────────────────────────
// Definitions live on the project (ProjectCustomField server-side);
// values ride on every task/milestone row as `customFieldValues`,
// keyed by `String(fieldId)`.
export type CustomFieldType = "tag" | "text" | "date" | "member";

// One selectable option of a tag-type field. `id` is an opaque
// client-minted string — VALUES store option ids, never labels, so
// renaming/recoloring an option never rewrites task rows.
export type CustomFieldOption = {
    id: string;
    label: string;
    color: string;
    textColor?: string;
};

export type ProjectCustomFieldDef = {
    fieldId: number;
    fieldName: string;
    fieldType: CustomFieldType;
    /** Only tag-type fields carry options; empty for the rest. */
    options: CustomFieldOption[];
    sortOrder: number;
};

// Value shapes by field type:
//   tag    -> string[] of option ids
//   text   -> string
//   date   -> "YYYY-MM-DD"
//   member -> user-id string
export type CustomFieldValue = string | string[];
export type CustomFieldValues = Record<string, CustomFieldValue>;

// A TEAM-scoped label applied to whole PROJECTS, used to organize a
// long project list ("Client Work", "Q3", "Internal").
//
// Read the name carefully against `TagListProps` above — the two are
// opposite relations and sit side by side on `ProjectProps`:
//   • `projectTags`   — tags belonging to ONE project, applied to the
//                       TASKS inside it. Identified by `tagName`.
//   • `projectLabels` — labels from a team-wide catalog, applied to the
//                       PROJECT itself. Identified by `labelId`.
// Labels are addressed by id everywhere (assign, rename, delete) so a
// rename is one server-side UPDATE instead of a rewrite of every
// referencing row — the trap `projectTags` still lives with.
export type ProjectLabelProps = {
    labelId: number;
    name: string;
    color: string;
    textColor: string;
    // Only present on the catalog listing (`GET /project/label/`), where
    // it powers the "used by N projects" blast-radius hint before a
    // delete. Absent on the per-project payloads.
    projectCount?: number;
};

export type ProjectProps = {
    projectId: number;
    projectName: string;
    // Short uppercase code used as the prefix in task display IDs
    // (the "GEN" in "GEN-42"). Auto-derived on project create,
    // editable from project settings.
    projectCode?: string | null;
    projectTags: TagListProps[];
    // See ProjectLabelProps — NOT the same thing as projectTags.
    projectLabels?: ProjectLabelProps[];
    isPrivate?: boolean;
    isHidden?: boolean;
    /** The weekdays the project works, 1 = Monday ... 7 = Sunday (MIP-3182). */
    workingDays?: number[];
    isJoined?: boolean;
    /** Archived by its owner (MIP-1693). The list returns archived rows only with
     *  `include_archived=true`, and each row says so (MIP-1853). */
    archived?: boolean;
    archivedAt?: string | null;
    systemUserId?: string;
    /**
     * Another team owns this project and shared it with yours.
     *
     * Absent on an ordinary project rather than false — see
     * `_external_fields` in `prj_views.py` for why the API omits it. Read
     * it as a truthy check, never as `=== false`.
     *
     * `hostTeamId` matters beyond the label: task, milestone and member
     * endpoints are scoped to the team that OWNS the project, so anything
     * loading its contents has to address the host rather than the team
     * the user is currently viewing.
     */
    isExternal?: boolean;
    hostTeamId?: string;
    hostTeamName?: string;
};

export type TaskPriorityProps = {
    code: number | null;
    priority: string | null;
    color: string | null;
    textColor: string | null;
};

export type TaskEffortLevelProps = {
    code: number | null;
    level: string | null;
    color: string | null;
    textColor: string | null;
};

export type TaskCommentProps = {
    projectId: number | null;
    taskId: number;
    senderId: string;
    senderName: string;
    commentId: number;
    commentBody: PartialBlock[] | any[];
    /**
     * The comment's mirror v3 `Message` (a thread reply under the PM task header): a comment's
     * flag and reminder are the message ones on that row. `null` when the mirror is missing;
     * absent on a comment this client just made, until the list is read again (MIP-1434).
     */
    messageId?: string | null;
    reactions?: ReactionProps[];
    tsSent: string;
    tsUpdated: string;
    isEdited: boolean;
    /**
     * How the comment's LATEST write arrived, as the server reads it for THIS viewer
     * (genos-api `GET /task/comment/`, MIP-1486): `{ kind: "oauth" | "api_key" | ... }`,
     * with the key's or app's name only when the viewer is its owner. `null` when the
     * server does not know. Absent on an older API and on a comment this client just
     * made, until the list is read again: all of those mean "no chip".
     */
    via?: Record<string, unknown> | null;
    /** The reader blocks the sender: as `Message.fromBlocked`. */
    fromBlocked?: true;
};

// Audit-log row backing the new "Activity" tab. Mirrors `TaskActivity`
// in `backend_django/origin/models/task/task_activity_models.py`. The
// frontend treats `actionType` as an opaque string to keep the diff
// loose (new types can be added on the backend without a frontend
// schema bump); `formatActivity` switches on it.
export type TaskActivityProps = {
    activityId: number;
    actionType: string;
    fieldName: string | null;
    oldValue: unknown;
    newValue: unknown;
    metadata: Record<string, unknown>;
    actor: {
        userId: string | number | null;
        userName: string | null;
        avatarImgPath: string | null;
    } | null;
    tsCreatedAt: string;
    // Only on a row from the PROGRESS feed (`GET /task/progress/`, MIP-1351):
    // the task the change happened to, and how far below the one asked about
    // (1 = a direct child's, 2 = a grandchild's...).
    factId?: number;
    depth?: number;
    sourceTask?: TaskProgressSourceProps;
};

export type TaskProgressSourceProps = {
    id: string;
    displayId: string;
    title: string | null;
    isMilestone: boolean;
    isDeleted: boolean;
};

/** One page of `GET /task/progress/`: what changed at or under a task. */
export type TaskProgressPage = {
    entries: TaskActivityProps[];
    /** Pass back as `cursor` for the next page; null on the last. */
    nextCursor: string | null;
};

/** Does this history row hold the description it replaced, so it can be put
 *  back (MIP-738)? Only a `description_edited` row that an agent, an API key
 *  or MCP wrote carries one; the editor's own autosave does not. */
export const keepsPreviousBody = (row: TaskActivityProps): boolean =>
    row.actionType === "description_edited" && row.metadata?.previousBodyKept === true;

// One branch / PR delivering a task — `GET /task/deliveries/`, which
// serializes `TaskDelivery` through `delivery_as_dict` (snake_case, the
// same shape the agent tools return). `pr_url` is null for a branch
// with no PR yet; `branch` is null for a backfilled PR whose branch was
// never recorded.
export type TaskDeliveryState = "branch" | "open" | "merged" | "closed" | "unknown";

export type TaskDeliveryProps = {
    delivery_id: number;
    repo: string;
    branch: string | null;
    pr_url: string | null;
    pr_number: number | null;
    pr_title: string | null;
    state: TaskDeliveryState;
    merged_at: string | null;
    source: "webhook" | "manual" | "backfill";
};

export type TaskStatusProps = {
    code: number | null;
    status: string | null;
    color: string | null;
    textColor: string | null;
};

// One row out of TaskDependency, hydrated against the "other" endpoint.
// When this ref appears in `blocking`, `otherTaskId` is the blocked
// task; when it appears in `blockedBy`, it's the blocker.
export type TaskDependencyRef = {
    dependencyId: number;
    otherTaskId: number;
    displayId: string | null;
    projectId: number | null;
    projectName: string | null;
    title: string;
    status: TaskStatusProps;
    /** The status the closed-ancestor rule reads for that task (a task under a Closed or
     *  Deleted parent or milestone reads Closed or Deleted); `status` stays its own. Absent
     *  from an older server: read it through `refEffectiveStatus`, which falls back (MIP-1549). */
    effectiveStatus?: string | null;
    assigneeUserId: string | number | null;
    isMilestone: boolean;
};

export type TaskDependencies = {
    blocking: TaskDependencyRef[];
    blockedBy: TaskDependencyRef[];
};

export type RepeatFrequency = "daily" | "weekdays" | "weekly" | "monthly";

/** The rule of a repeating task (MIP-4106). `weekdays`: 0 = Monday to 6 = Sunday. */
export type RepeatRule = {
    frequency: RepeatFrequency;
    weekdays: number[];
    monthDay: number | null;
    /** The task is created this many days before its due date: 0, 1, 3 or 7. */
    daysBefore: number;
};

/** A task's repeat as a list row carries it. */
export type TaskRepeatRowProps = RepeatRule & {
    id: number;
    state: "active" | "paused";
    /** The date this task is for. */
    date: string | null;
};

/** The same as the open task carries it. */
export type TaskRepeatProps = TaskRepeatRowProps & {
    timeZone?: string;
    pausedReason?: string | null;
    /** The due date of the next task; null while paused. */
    nextDate?: string | null;
    earlierOpen?: { count: number; taskId: number | null };
};

export type TaskProps = {
    id?: number;
    // Human-readable task ID shown to users ("GEN-42"). Falls back to
    // "#<id>" for orphan tasks without a project / pre-migration rows.
    // Backend computes this from `project.code` + `project_task_number`
    // and emits it on every task response.
    displayId?: string | null;
    project: ProjectProps | null;
    // The project the server held the task in when this copy was read or last saved (MIP-2524),
    // set by `loadSpecificTask` and the save. The project picker changes `project` and keeps this,
    // so a save can tell "the person moved it" from "this copy is older than a move".
    storedProjectId?: number;
    // What this copy's fields were when it was read from the server or last saved, one string
    // per field (`storedFieldsOf`): a save sends only the fields that differ, so a copy older
    // than a change made elsewhere does not put the old value back (MIP-2917). Set by
    // `loadSpecificTask` and the save; a copy without it sends every field.
    storedFields?: Record<string, string>;
    title: string;
    body: PartialBlock[];
    // `null` means "Unassigned" — backend `TaskMaster.assignee` is a
    // SET_NULL FK so a task can legitimately have no assignee, and
    // creating one defaults to null. The reporter is set at creation (the
    // creator) but `reporter` is a SET_NULL FK too: a hard-deleted account
    // leaves `null` here, and `GET /task/getTask/` sends exactly that. Read it
    // as "a person who is gone", never as the person looking at it (MIP-1730).
    assignee: UserProps | null;
    reporter: UserProps | null;
    // Additional members working on the task beside the single
    // `assignee`. Backend `TaskMaster.collaborators` is a M2M; the read
    // endpoints always emit an array (empty when none). Optional here so
    // partial TaskProps built by non-read callers can omit it — the save
    // paths then OMIT the key rather than sending `[]` (which would clear
    // the server-side set). Deliberately NOT on `TaskTableProps`: the
    // table doesn't surface collaborators.
    collaborators?: UserProps[];
    chatType: number | null;
    chatId: number | null;
    threadId: number | null;
    dueDate: string;
    daysLeft?: number;
    // Optional planning start date. Backend serializes it as an
    // ISO yyyy-mm-dd string (matching the dueDate shape) or null.
    startDate?: string | null;
    createdDate?: string;
    updatedAt?: string;
    status: TaskStatusProps;
    // The project status this task reads as (MIP-2493). Honoured only while its
    // category equals `status.status` (see utils/projectStatus.ts).
    customStatusId?: number | null;
    // A status picked here and not stored yet: the next save sends it. Never cached.
    customStatusPick?: number;
    priority: TaskPriorityProps;
    effortLevel: TaskEffortLevelProps;
    tags: TagListProps[];
    concatTags?: string;
    links: {
        id: string;
        url: string;
        title: string;
        isGitHub: boolean;
        // True when this link was auto-appended by the PR auto-link
        // mechanism (branch head ref contained the task's display ID).
        // Manually pasted links from DynamicURLManager omit this flag.
        // Used by the PR column so it can keep surfacing the PR badge
        // even after the source branch has been deleted (typical
        // post-merge cleanup).
        isAutoLinked?: boolean;
        // True when the app found this address in the description and the person who had the
        // task open did not write it there. The server does nothing on GitHub for such a link.
        foundInText?: boolean;
    }[];
    attachments: AttachmentFileProps[];
    parentTaskId: number | null;
    rootTaskId: number | null;
    // AI sessions that worked on this task in the last minutes (MIP-3284, API MIP-3283): a
    // stateless hint the server derives, never set here. Read through `parseAgentPresence`;
    // absent or malformed means nobody.
    agentsRecentlyOnIt?: unknown;
    // True if this task row is the backing task of a milestone (i.e.
    // `MilestoneMaster` points to it via its `task` FK). When true the
    // preview pane routes to MilestonePreview instead of TaskPreview.
    isMilestone?: boolean | null;
    // FK back to MilestoneMaster.milestone_id when this task either is
    // the milestone (alongside `isMilestone=true`) or is a child task
    // inside the milestone.
    milestoneId?: number | null;
    sprintId?: number | null;
    // Project folder picked in the create form (MIP-847); not a persisted TaskProps field.
    folderId?: number | null;
    // The task's repeat, null when it has none; absent while the server's switch is off
    // (MIP-4106). Never part of a save: `TaskRepeatControl` changes it by its own route.
    repeat?: TaskRepeatProps | null;
    // Values for the project's custom fields, keyed by String(fieldId).
    // `undefined` means "not loaded" (e.g. a pre-deploy cache entry) —
    // save paths must OMIT the key in that case rather than sending {}
    // (which would clear the server-side map).
    customFieldValues?: CustomFieldValues;
};

export type TaskTableProps = {
    id: string | null;
    // Human-readable task ID — see TaskProps.displayId.
    displayId?: string | null;
    title: string | null;
    priority: string | null;
    effortLevel: string | null;
    createdDate: string | null;
    updatedAt: string | null;
    // When this task, or anything under it, last had real progress (MIP-1351):
    // the later of its own last change and its descendants' (a milestone's row
    // carries the milestone's). Unlike `updatedAt` it moves when only a CHILD
    // changed. Null until the server has recorded any (the backfill has not run
    // for old tasks, or a row from before this field).
    lastProgressAt?: string | null;
    // AI sessions that worked on this task in the last minutes (MIP-3284, API MIP-3283): a
    // stateless hint the server derives, never set here. Read through `parseAgentPresence`;
    // absent or malformed means nobody.
    agentsRecentlyOnIt?: unknown;
    dueDate: string | null;
    daysLeft: number | null;
    // Optional planning start date — paired with dueDate.
    startDate?: string | null;
    status: string | null;
    // See `TaskProps.customStatusId` / `customStatusPick` (MIP-2493).
    customStatusId?: number | null;
    customStatusPick?: number;
    assigneeId: string | null;
    assigneeEmail: string | null;
    assigneeName: string | null;
    assigneeImgPath: string | null;
    parentTaskId: string | null;
    rootTaskId?: number | null;
    threadId: number | null;
    tags: TagListProps[];
    concatTags: string | null;
    teamId: string | null;
    projectId: number | null;
    // External links attached to this task. Carried on the table row
    // for future column renderers; the PR column itself sources its
    // PRs from the auto-link endpoint (`/github/pulls/for-task/`), not
    // from this field — that's intentional, see PrStatusCell.
    links?: TaskProps["links"];
    // True for the backing task of a milestone. Renders with a flag
    // icon in the table and double-click routes to MilestonePreview.
    isMilestone?: boolean | null;
    // FK back to MilestoneMaster.milestone_id when this task belongs to
    // a milestone (either is the milestone itself, or is a child task
    // inside the milestone).
    milestoneId?: number | null;
    sprintId?: number | null;
    // See `TaskProps.repeat`.
    repeat?: TaskRepeatRowProps | null;
    // Values for the project's custom fields — see TaskProps.
    customFieldValues?: CustomFieldValues;
};

export type TaskType = {
    id: number;
    statuses: string[];
    name: string;
};

export type TaskTypesProps = {
    all: TaskType;
    ongoing: TaskType;
    closed: TaskType;
    deleted: TaskType;
};

export type SearchTeamTasksResponse = {
    projectId: number;
    projectName: string;
    projectCode?: string | null;
    projectTags: TagListProps[];
    systemUserId: string;
    taskId: number;
    displayId?: string | null;
    title: string;
    // True for milestone backing rows — the search results and the
    // sidebar Recents list render a flag icon for these.
    isMilestone?: boolean;
    // `/search/taskByDisplayId/` only: the milestone's own id on a milestone row
    // (a milestone opens by it). Absent on a task, and on an older backend.
    milestoneId?: number;
    status: TaskStatusProps;
    tsUpdated: string;
    // `/search/tasks/` only (MIP-1990): who the task is assigned to, for the search rows.
    assigneeId?: string | null;
    assigneeName?: string | null;
    // `/task/recent/` only: when the signed-in user last opened the task.
    tsOpened?: string;
};

export type FileProps = {
    attachmentId: number;
    url: string;
    name: string;
    width: number;
    height: number;
};

export type ImageSizeProps = {
    width: number;
    height: number;
};

export type TaskMetaProps = {
    taskId: number;
    parentTaskId: number | null;
    project: ProjectProps;
    title: string;
    status: TaskStatusProps;
    tsUpdated: string;
    error?: string;
};

export type TaskMetaTreeNode = TaskMetaProps & { children: TaskMetaTreeNode[] };

/** One of a project's statuses (MIP-2492), as `/projects/<id>/statuses/` lists it. */
export type ProjectStatusDef = {
    statusId: number;
    name: string;
    /** The system status it counts as: Open, WIP, Blocked, Pending or Closed. */
    category: string;
    /** Set on a built-in; its name is translated while it still equals this. */
    builtinKey: string | null;
    /** `#rrggbb`, a colour name, or "" for the category's own colour. */
    color: string;
    sortOrder: number;
    isDefault: boolean;
    isArchived: boolean;
    canTurnOff: boolean;
    canDelete: boolean;
};

/** A quick status button of a project (MIP-2603): "before status → after status → title". */
export type ProjectStatusAction = {
    /** Null on the computed defaults of a project that never set up its statuses. */
    actionId: number | null;
    /** Null on those too: `beforeKey` / `afterKey` stand in for the ids. */
    beforeStatusId: number | null;
    afterStatusId: number | null;
    /** The built-in key of each side; null for a status the team added. */
    beforeKey: string | null;
    afterKey: string | null;
    /** Null: the default title, translated for the viewer. Otherwise shown as typed. */
    title: string | null;
    /** What a null title is translated by; null for a pair with no default. */
    defaultKey: "start" | "mark_ready" | "complete" | "resume" | "reopen" | null;
    enabled: boolean;
};
