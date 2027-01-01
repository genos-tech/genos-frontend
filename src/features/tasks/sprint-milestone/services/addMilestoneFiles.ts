import { toast } from "../../../../components/ui/feedback/toastStore";
import { fmt, getMessages } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { AttachmentFileProps } from "../../../../types/tasks";
import { uploadTaskAttachments } from "../../services/uploadTaskAttachments";

/**
 * The files staged in the create form go to the new milestone's own task (MIP-4147), one at a
 * time so a failed one does not keep the others back. The milestone exists by then, and pressing
 * Create again would make a second one, so the form does not wait for a retry as it does for a
 * task: a message that stays until closed names what did not go up. Never throws.
 */
export const addMilestoneFiles = async (
    taskId: number | null | undefined,
    files: AttachmentFileProps[],
    accessToken: string | null
): Promise<void> => {
    const failed: string[] = [];
    for (const file of files) {
        try {
            if (taskId == null) throw new Error("The new milestone came back without its task.");
            await uploadTaskAttachments(taskId, [file], accessToken);
        } catch (error) {
            console.error("[addMilestoneFiles] upload failed:", error);
            failed.push(file.name || file.file.name);
        }
    }
    if (failed.length === 0) return;
    toast.error(
        fmt(withTasks(getMessages()).tasks.errors.milestoneFilesNotAdded, {
            files: failed.join(", "),
        }),
        // One per milestone: a second one's message must not replace the first's.
        { id: `milestone-files-not-added-${taskId}`, duration: null }
    );
};
