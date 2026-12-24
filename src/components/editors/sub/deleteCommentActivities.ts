import axios, { AxiosError } from "axios";

import { whenApiAnswers } from "../../../services/api";
import { v3ApiBaseURL } from "../../../services/v3Api";
import type { CommentHostContext } from "./commentMentions";

export type CommentApiAuth = {
    accessToken: string | null;
    teamId: string;
};

// The most ids the API takes in one request.
const MAX_COMMENT_IDS = 200;
// Waited after the API answers again, so that a renewed token is in place.
export const RETRY_AFTER_MS = 2_000;

// The failures that can pass: no answer at all, a token to renew, a busy or restarting server.
export const canPass = (error: AxiosError): boolean => {
    const status = error.response?.status;
    return (
        status === undefined || status === 401 || status === 408 || status === 429 || status >= 500
    );
};

/**
 * Tell the API which comments of a task body or note were deleted, so the activity rows that
 * announced them go too (MIP-3603).
 *
 * Fire and forget, on plain axios: the comment is already deleted in the document, so a
 * failure shows no toast and no banner. A failure that can pass is sent once more when the API
 * answers again (MIP-3660), with the token of that moment (`getAuth`).
 */
export const deleteCommentActivities = (
    host: CommentHostContext | null,
    commentIds: string[],
    getAuth: () => CommentApiAuth
): void => {
    const { accessToken, teamId } = getAuth();
    if (!host || !accessToken || !teamId) return;
    const objectId = host.surfaceType === 5 ? host.taskId : host.noteId;
    if (objectId === undefined) return;

    const url = `${v3ApiBaseURL()}/api/v3/activities/surface-comment/`;
    const meta = host.surfaceType === 5 ? { taskId: objectId } : { noteId: objectId };

    for (let from = 0; from < commentIds.length; from += MAX_COMMENT_IDS) {
        const data = {
            surface_type: host.surfaceType,
            team_id: teamId,
            meta,
            comment_ids: commentIds.slice(from, from + MAX_COMMENT_IDS),
        };
        const send = (token: string) =>
            axios.delete(url, {
                headers: { Authorization: `Bearer ${token}` },
                withCredentials: true,
                data,
            });
        const again = () =>
            setTimeout(() => {
                const token = getAuth().accessToken;
                if (token) void send(token).catch(() => {});
            }, RETRY_AFTER_MS);
        void send(accessToken).catch((error: AxiosError) => {
            if (canPass(error)) whenApiAnswers(again);
        });
    }
};
