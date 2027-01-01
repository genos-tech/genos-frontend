import { chatTypeCodeToSlug } from "../../utils/entityHref";
import { taskNotePath } from "../../utils/note";
import type { FirstRecord } from "./firstStepsApi";

/** The page of the record itself: "Open it". */
export const recordHref = ({ task, note }: FirstRecord): string => {
    if (task) return `/workspace/tasks/project/${task.project_id}/task/${task.task_id}`;
    if (!note) return "/workspace";
    const id = note.note_id;
    if (note.note_type === 2 && note.project_id) {
        return taskNotePath(note.project_id, note.task_id, id);
    }
    if (note.note_type === 3 && note.chat_id) {
        const slug = chatTypeCodeToSlug(note.chat_type);
        return `/workspace/notes/chat/${slug}/${note.chat_id}/thread/${note.thread_id ?? "0"}/note/${id}`;
    }
    return `/workspace/notes/${note.team_folder ? "team" : "my"}/${id}`;
};
