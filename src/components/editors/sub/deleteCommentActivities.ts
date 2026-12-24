import axios from "axios";

import { v3ApiBaseURL } from "../../../services/v3Api";
import type { CommentHostContext } from "./commentMentions";

export type CommentApiAuth = {
    accessToken: string | null;
    teamId: string;
};

// The most ids the API takes in one request.
const MAX_COMMENT_IDS = 200;

/**
 * Tell the API which comments of a task body or note were deleted, so the activity rows that
 * announced them go too (MIP-3603).
 *
 * Fire and forget, on plain axios: the comment is already deleted in the document, so a
 * failure shows no toast and no banner.
 */
export const deleteCommentActivities = (
    host: CommentHostContext | null,
    commentIds: string[],
    { accessToken, teamId }: CommentApiAuth
): void => {
    if (!host || !accessToken || !teamId) return;
    const objectId = host.surfaceType === 5 ? host.taskId : host.noteId;
    if (objectId === undefined) return;

    for (let from = 0; from < commentIds.length; from += MAX_COMMENT_IDS) {
        void axios
            .delete(`${v3ApiBaseURL()}/api/v3/activities/surface-comment/`, {
                headers: { Authorization: `Bearer ${accessToken}` },
                withCredentials: true,
                data: {
                    surface_type: host.surfaceType,
                    team_id: teamId,
                    meta: host.surfaceType === 5 ? { taskId: objectId } : { noteId: objectId },
                    comment_ids: commentIds.slice(from, from + MAX_COMMENT_IDS),
                },
            })
            .catch(() => {});
    }
};
