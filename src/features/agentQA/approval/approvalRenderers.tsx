// Per-tool structured previews for the write-tool ApprovalCard.
//
// The backend's `tool_call_pending_approval` event already carries the
// model's proposed arguments (friendly-ized server-side: raw ids →
// project names / usernames / display_ids, and `update_tasks_bulk`
// rows enriched with a `current` field snapshot). For small tools the
// card's key:value fallback is fine; for composite tools
// (`create_task_plan`'s milestone + task tree, `update_tasks_bulk`'s
// batch diff) it's unreadable — these renderers turn the same args
// into a reviewable layout.
//
// Adding a preview for a new tool = add a component + one entry here.
// Tools without an entry keep the fallback, so this file can never
// regress an existing approval flow.

import type { FC } from "react";

import { AddCommentPreview } from "./AddCommentPreview";
import { BlockEditPreview } from "./BlockEditPreview";
import { BulkUpdatePreview } from "./BulkUpdatePreview";
import { hasCalendarCardFacts } from "./calendarCardFacts";
import {
    CreateCalendarEventPreview,
    DeleteCalendarEventPreview,
    UpdateCalendarEventPreview,
} from "./CalendarEventPreview";
import { DeleteCommentPreview, UpdateCommentPreview } from "./CommentWritePreview";
import { CreateTaskPreview } from "./CreateTaskPreview";
import { ApproveJoinRequestPreview, DeclineJoinRequestPreview } from "./JoinRequestPreview";
import { DeleteMilestonePreview, ManageMilestonePreview } from "./MilestoneWritePreview";
import {
    DeleteNoteFolderPreview,
    DeleteNotePreview,
    ManageNoteSharingPreview,
} from "./NoteDeleteSharePreview";
import { FavoriteNotePreview, ManageNoteFolderPreview } from "./NoteFolderWritePreview";
import { NoteWritePreview } from "./NoteWritePreview";
import { without } from "./previewValues";
import { AddProjectTagPreview, ManageProjectLabelsPreview } from "./ProjectCatalogPreview";
import { DeleteProjectPreview } from "./ProjectDeletePreview";
import { ManageProjectMembersPreview, ManageProjectPreview } from "./ProjectWritePreview";
import { RestoreTaskBodyPreview } from "./RestoreBodyPreview";
import { RestoreNoteVersionPreview } from "./RestoreNoteVersionPreview";
import { DeleteSprintPreview, ManageSprintPreview } from "./SprintWritePreview";
import { DeleteTaskAttachmentPreview } from "./TaskAttachmentPreview";
import { TaskPlanPreview } from "./TaskPlanPreview";
import { CreateTodoPreview, DeleteTodoPreview, UpdateTodoPreview } from "./TodoWritePreview";
import { UpdateTaskPreview } from "./UpdateTaskPreview";

export interface ApprovalPreviewProps {
    args: Record<string, unknown>;
    // The backend predicts whether the write can be undone, and the card says so
    // itself (`UndoChip`). A preview that used to say "cannot be undone" leaves it
    // out then, so the card does not say it twice. Absent (older backends): as before.
    undoKnown?: boolean;
}

interface Card {
    preview: FC<ApprovalPreviewProps>;
    // The arguments this card says itself, with what the server adds for it (`current`, names).
    // Anything else in a call is listed under the card (`OtherFields`), so that nobody approves a
    // field they were not shown (MIP-3818). `approvalCardShowsEverything.test.tsx` checks it.
    says: string[];
    // For a tool that does one of several things: the field that says which, and the ones this card
    // can draw. A call that asks for another gets the plain list of its fields, never a card that
    // reads as one of these.
    does?: { field: string; known: string[] };
}

const words = (list: string) => list.split(" ");
/** `says`: the field names; the one that says what is done is written `action=create|rename`. */
const card = (preview: FC<ApprovalPreviewProps>, says: string): Card => {
    const fields = words(says).map((word) => word.split("="));
    const doing = fields.find(([, known]) => known);
    return {
        preview,
        says: fields.map(([field]) => field),
        ...(doing ? { does: { field: doing[0], known: doing[1].split("|") } } : {}),
    };
};

const CALENDAR =
    "account calendar_id event_id summary description location start_iso end_iso time_zone attendees add_meet account_label account_default account_count member_time_zone event_found current";
const NOTE = "note_type note_id note_title";

const approvalRenderers: Record<string, Card> = {
    create_task: card(
        CreateTaskPreview,
        "project_id title content_text assignee_id milestone_id parent_task_id status priority effort_level due_date start_date tags reporter_id template collaborators custom_fields links"
    ),
    create_task_plan: card(
        TaskPlanPreview,
        "project_id milestone existing_milestone_id parent_task_id default_assignee_id tasks"
    ),
    // `base_body_hash` only refuses an edit of a text that has changed.
    update_task: card(
        UpdateTaskPreview,
        "task_id current title content_text body_append body_prepend body_replace base_body_hash status priority effort_level due_date start_date milestone_id parent_task_id project_id collaborators reporter_id tags custom_fields links"
    ),
    update_tasks_bulk: card(BulkUpdatePreview, "updates"),
    add_comment: card(AddCommentPreview, "task_id body_text"),
    // The two writes on a comment of the caller's own, and the description
    // restore (which is also reversible).
    update_comment: card(
        UpdateCommentPreview,
        "task_id comment_id body_text reaction remove_reaction flag comment"
    ),
    delete_comment: card(DeleteCommentPreview, "task_id comment_id"),
    // A file on a task (AGENT_PARITY_TOOLS): the card names the file, its size and type.
    delete_task_attachment: card(DeleteTaskAttachmentPreview, "task_id attachment_id current"),
    restore_task_body: card(RestoreTaskBodyPreview, "task_id activity_id"),
    // One card per to-do write, and one for the milestone tool (it branches
    // on its `action`) plus one for its delete.
    update_todo_item: card(
        UpdateTodoPreview,
        "item_id title notes_text target_date remind_at remind_in_minutes cancel_reminder category clear_category is_completed time_zone current"
    ),
    create_todo_item: card(
        CreateTodoPreview,
        "title notes_text target_date remind_at remind_in_minutes category task_id comment_id time_zone"
    ),
    delete_todo_item: card(DeleteTodoPreview, "item_id current"),
    manage_milestone: card(
        ManageMilestonePreview,
        "action=create|update|create_folder|rename_folder|delete_folder|convert milestone_id project_id title description_markdown status priority effort_level start_date due_date tags assignee_ids milestone_folder_id sprint_id folder_name task_id current"
    ),
    delete_milestone: card(DeleteMilestonePreview, "milestone_id current"),
    // The same split for sprints: one card for the tool that branches on its
    // `action`, one for its delete.
    manage_sprint: card(
        ManageSprintPreview,
        "action=create|update sprint_id project_id name start_date end_date"
    ),
    delete_sprint: card(DeleteSprintPreview, "sprint_id"),
    // Projects: one card per tool, each branching on its `action` (create or
    // change a project; add or remove a member, or change a member's role).
    manage_project: card(
        ManageProjectPreview,
        "action=create|update project_id name code is_private member_ids"
    ),
    manage_project_members: card(
        ManageProjectMembersPreview,
        "action=add|set_role|remove project_id user_id role unassign_open_tasks"
    ),
    // A project's tag list and the team's project labels, answering a request
    // to join a project, and (in the app only) deleting a project for good.
    add_project_tag: card(AddProjectTagPreview, "project_id tag_name color"),
    manage_project_labels: card(
        ManageProjectLabelsPreview,
        "action=create|assign|unassign project_id label_ids name color"
    ),
    approve_join_request: card(ApproveJoinRequestPreview, "inbox_item_id"),
    decline_join_request: card(DeclineJoinRequestPreview, "inbox_item_id"),
    delete_project: card(DeleteProjectPreview, "project_id project_name"),
    // One component for both note writes — it branches on the presence
    // of `note_id` in the args (only updates have one).
    create_note: card(
        NoteWritePreview,
        "note_type title content_text project_id task_id folder_id chat_id chat_name thread_id"
    ),
    update_note: card(NoteWritePreview, `${NOTE} title content_text folder_id`),
    // One block of a note (MIP-3275): the old words beside the new. The block's id and hash say
    // nothing to a person; the words do.
    edit_note_block: card(
        BlockEditPreview,
        `${NOTE} op=replace|insert_after|delete content_text block_id base_block_hash block_old_text block_old_type`
    ),
    // Note folders and favorites: a card for the folder tool (it branches on
    // its `action`) and one for starring or unstarring a note or a folder.
    manage_note_folder: card(
        ManageNoteFolderPreview,
        "action=create|rename|move folder_id name parent_folder_id space"
    ),
    favorite_note: card(FavoriteNotePreview, `${NOTE} favorite folder_id`),
    // The note writes that can't be taken back or that change who has access:
    // two deletes, and one card for sharing that branches on its `action`.
    delete_note: card(DeleteNotePreview, NOTE),
    delete_note_folder: card(DeleteNoteFolderPreview, "folder_id include_contents"),
    manage_note_sharing: card(
        ManageNoteSharingPreview,
        `${NOTE} action=share|unshare user_id role`
    ),
    // Putting an earlier version of a note back (the current text is kept as a
    // version first, so it can be undone).
    restore_note_version: card(RestoreNoteVersionPreview, `${NOTE} version_no`),
    // Calendar events (AGENT_PARITY_TOOLS, MIP-1059): behind `flagged` below, so the three cards a
    // member sees today do not change until the server sends what the new ones read.
    create_calendar_event: card(CreateCalendarEventPreview, CALENDAR),
    update_calendar_event: card(UpdateCalendarEventPreview, CALENDAR),
    delete_calendar_event: card(DeleteCalendarEventPreview, CALENDAR),
};

// Tools whose structured card exists only while the server's flag is on. They pause for approval with
// the flag off too, and the card is then the key:value fallback it has always been: a renderer here
// answers only for a card whose `arguments` carry the facts the flag adds.
const flagged: Record<string, (args: Record<string, unknown>) => boolean> = {
    create_calendar_event: hasCalendarCardFacts,
    update_calendar_event: hasCalendarCardFacts,
    delete_calendar_event: hasCalendarCardFacts,
};

export const getApprovalRenderer = (
    toolName: string,
    args?: Record<string, unknown>
): FC<ApprovalPreviewProps> | undefined => {
    const gate = flagged[toolName];
    // No arguments to look at (a caller that only asks "is there a card for this tool?") is a yes.
    if (gate && args && !gate(args)) return undefined;
    const found = approvalRenderers[toolName];
    const asked = found?.does && args?.[found.does.field];
    if (asked && !found.does?.known.includes(String(asked))) return undefined;
    return found?.preview;
};

/** The arguments of a call that its card does not say itself. */
export const unsaidArgs = (
    toolName: string,
    args: Record<string, unknown>
): Record<string, unknown> => without(args, approvalRenderers[toolName]?.says ?? []);
