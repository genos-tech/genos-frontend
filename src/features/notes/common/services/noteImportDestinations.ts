import { fmt, Messages } from "../../../../i18n";
import { compareText } from "../../../../i18n/collate";
import { ChatNoteMetaProps, MyNoteFolderProps, TaskNoteMetaProps } from "../../../../types/notes";
import { formatTaskDisplayId } from "../../../tasks/utils/taskDisplayId";

/**
 * Destinations offered by the "Import Markdown…" dialog on the task and
 * chat surfaces.
 *
 * A note can only live under a real task or a real chat, so the pickers
 * list ONLY those. The sidebar's grouping rows — the project root, and the
 * "DM" / "GM" / "PM" chat-type roots — are containers, not note anchors,
 * and never appear here. That's why the destinations are derived from the
 * note meta (each row is a task/chat that demonstrably anchors notes)
 * rather than from a task or channel list.
 */

export type TaskNoteDestination = {
    /** Stable Select value. */
    key: string;
    projectId: number;
    /** Null: the project itself, for a note of no task. */
    taskId: number | null;
    /** "Project › Milestone › Task" — the sidebar's own nesting, flattened. */
    label: string;
};

export type ChatNoteDestination = {
    key: string;
    chatType: number;
    chatId: number;
    isThread: boolean;
    threadId: number;
    /** "DM › Alex" (with the thread named when the anchor is a thread). */
    label: string;
};

export const taskDestinationKey = (projectId: number, taskId: number | null) =>
    `${projectId}-${taskId}`;

export const chatDestinationKey = (
    chatType: number,
    chatId: number,
    isThread: boolean,
    threadId: number
) => `${chatType}-${chatId}-${isThread ? 1 : 0}-${threadId}`;

const SEP = " › ";

/**
 * One row per task that holds task notes, labelled with its container
 * chain. Milestone-backing tasks are valid destinations (the milestone
 * folder in the sidebar IS a task); project rows are not.
 */
export const buildTaskNoteDestinations = (
    meta: TaskNoteMetaProps[],
    t: Messages
): (TaskNoteDestination & { taskId: number })[] => {
    const byKey = new Map<string, TaskNoteDestination & { taskId: number }>();

    for (const note of meta) {
        // A note of no task is no destination.
        if (note.taskId == null) continue;
        const key = taskDestinationKey(note.projectId, note.taskId);
        if (byKey.has(key)) continue;

        const projectName =
            note.projectName ||
            fmt(t.notes.defaults.projectFallback, { projectId: note.projectId });
        const displayId = formatTaskDisplayId({ taskId: note.taskId, displayId: note.displayId });
        // "Fix login GEN-42", the same pairing the sidebar folder row
        // shows. Untitled tasks fall back to the id alone rather than
        // repeating it ("Task #42 #42").
        const taskName = note.taskTitle
            ? displayId
                ? `${note.taskTitle} ${displayId}`
                : note.taskTitle
            : displayId || fmt(t.notes.defaults.taskFallback, { taskId: note.taskId });

        // Mirror the sidebar's nesting in the label. The milestone crumb
        // is only known for notes whose task sits inside one.
        const crumbs = [projectName];
        if (note.milestoneId != null) {
            crumbs.push(
                note.milestoneTitle ||
                    fmt(t.notes.defaults.milestoneFallback, { milestoneId: note.milestoneId })
            );
        }
        crumbs.push(taskName);

        byKey.set(key, {
            key,
            projectId: note.projectId,
            taskId: note.taskId,
            label: crumbs.join(SEP),
        });
    }

    return Array.from(byKey.values()).sort((a, b) =>
        compareText(a.label, b.label, { sensitivity: "base" })
    );
};

export const chatTypeLabel = (chatType: number, t: Messages): string => {
    switch (chatType) {
        // 4 (MDM) shares the DM bucket, same as the sidebar grouping.
        case 1:
        case 4:
            return t.notes.chatTypes.dm;
        case 2:
            return t.notes.chatTypes.gm;
        case 3:
            return t.notes.chatTypes.pm;
        default:
            return t.notes.chatTypes.chat;
    }
};

/**
 * One row per chat anchor that holds chat notes. Chat notes anchor to a
 * channel OR to a thread inside it, and those are different destinations,
 * so both parts of the anchor are part of the row's identity.
 */
export const buildChatNoteDestinations = (
    meta: ChatNoteMetaProps[],
    t: Messages
): ChatNoteDestination[] => {
    const byKey = new Map<string, ChatNoteDestination>();

    for (const note of meta) {
        const key = chatDestinationKey(note.chatType, note.chatId, note.isThread, note.threadId);
        if (byKey.has(key)) continue;

        const typeName = chatTypeLabel(note.chatType, t);
        const chatName = note.chatName || `${typeName} ${note.chatId}`;
        const label = note.isThread
            ? [typeName, chatName, `${t.notes.header.threadCrumb} ${note.threadId}`].join(SEP)
            : [typeName, chatName].join(SEP);

        byKey.set(key, {
            key,
            chatType: note.chatType,
            chatId: note.chatId,
            isThread: note.isThread,
            threadId: note.threadId,
            label,
        });
    }

    return Array.from(byKey.values()).sort((a, b) =>
        compareText(a.label, b.label, { sensitivity: "base" })
    );
};

/** One searchable row in the destination picker. */
export type DestinationOption = { key: string; label: string };

// Flatten the folder forest into full-path rows ("Work › Clients › Acme"),
// name-sorted per level. Paths rather than the indentation ModalMoveToFolder
// uses, because these rows are SEARCHED: typing a parent folder's name has
// to surface everything under it.
export const flattenFolders = (folders: MyNoteFolderProps[]): DestinationOption[] => {
    const byParent = new Map<number | null, MyNoteFolderProps[]>();
    for (const f of folders) {
        const key = f.parentFolderId ?? null;
        const bucket = byParent.get(key) ?? [];
        bucket.push(f);
        byParent.set(key, bucket);
    }
    const rows: DestinationOption[] = [];
    const walk = (parentId: number | null, prefix: string) => {
        const kids = [...(byParent.get(parentId) ?? [])].sort((a, b) =>
            compareText(a.name, b.name, { sensitivity: "base" })
        );
        for (const f of kids) {
            const label = prefix ? `${prefix} › ${f.name}` : f.name;
            rows.push({ key: String(f.folderId), label });
            walk(f.folderId, label);
        }
    };
    walk(null, "");
    return rows;
};

/** The project itself, offered beside the tasks when the import starts at a note of no task. */
export const projectNoteDestination = (
    projectId: number,
    meta: TaskNoteMetaProps[],
    t: Messages
): TaskNoteDestination => ({
    key: taskDestinationKey(projectId, null),
    projectId,
    taskId: null,
    label:
        meta.find((note) => note.projectId === projectId && note.projectName)?.projectName ||
        fmt(t.notes.defaults.projectFallback, { projectId }),
});
