import axios from "axios";

import { v3ApiBaseURL } from "../../../services/v3Api";
import type { CommentHostContext } from "./commentMentions";
import type { CommentApiAuth } from "./deleteCommentActivities";

/**
 * Tell the API the new first line of an edited task-body or note comment, so the activity rows
 * that announced it show it (MIP-3659). The API changes only the writer's own rows and tells
 * nobody again.
 *
 * Fire and forget, on plain axios: the comment is already saved in the document, so a failure
 * shows no toast and no banner.
 */
export const updateCommentActivityLine = (
    host: CommentHostContext | null,
    commentId: string,
    firstLine: string,
    { accessToken, teamId }: CommentApiAuth
): void => {
    if (!host || !accessToken || !teamId) return;
    const objectId = host.surfaceType === 5 ? host.taskId : host.noteId;
    if (objectId === undefined) return;

    void axios
        .patch(
            `${v3ApiBaseURL()}/api/v3/activities/surface-comment/`,
            {
                surface_type: host.surfaceType,
                team_id: teamId,
                meta: host.surfaceType === 5 ? { taskId: objectId } : { noteId: objectId },
                comment_id: commentId,
                first_line: firstLine,
            },
            { headers: { Authorization: `Bearer ${accessToken}` }, withCredentials: true }
        )
        .catch(() => {});
};
