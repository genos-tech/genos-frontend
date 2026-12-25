import type { AttachmentFileProps } from "../../../types/tasks";
import type { UploadedTaskAttachment } from "./uploadTaskAttachments";

/** The panel's row for a file that has just been stored. */
export const attachmentFromUpload = (a: UploadedTaskAttachment): AttachmentFileProps => ({
    attachment_id: a.attachment_id,
    // A path string at runtime (see `AttachmentFileProps`).
    file: (a.file ?? a.attached_file) as File,
    file_url: a.file_url,
    file_base64: a.file_base64,
    name: a.name,
    type: a.attached_type,
});
