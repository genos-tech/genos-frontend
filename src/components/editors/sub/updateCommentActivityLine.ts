import axios, { AxiosError } from "axios";

import { whenApiAnswers } from "../../../services/api";
import { v3ApiBaseURL } from "../../../services/v3Api";
import type { CommentHostContext } from "./commentMentions";
import { canPass, CommentApiAuth, RETRY_AFTER_MS } from "./deleteCommentActivities";

// A request with no answer is given up after this long, so that the next one is not held for ever.
const TIMEOUT_MS = 30_000;

// Per comment: the number of the newest line asked for, and the request under way.
const newest = new Map<string, number>();
const underWay = new Map<string, Promise<void>>();

// Run `send` when no other request for this comment is under way, unless a newer line has been
// asked for by then. `send` must not reject.
const inTurn = (key: string, turn: number, send: () => Promise<void>): void => {
    const run = () => (newest.get(key) === turn ? send() : Promise.resolve());
    const before = underWay.get(key);
    const after = before ? before.then(run) : run();
    underWay.set(key, after);
    void after.then(() => {
        if (underWay.get(key) === after) underWay.delete(key);
    });
};

/**
 * Tell the API the new first line of an edited task-body or note comment, so the activity rows
 * that announced it show it (MIP-3659). The API changes only the writer's own rows and tells
 * nobody again.
 *
 * Fire and forget, on plain axios: the comment is already saved in the document, so a failure
 * shows no toast and no banner. The requests for one comment go one at a time, so the newest line
 * arrives last. A failure that can pass is sent once more when the API answers again
 * (MIP-3685), with the token of that moment (`getAuth`), unless a newer line was asked for.
 */
export const updateCommentActivityLine = (
    host: CommentHostContext | null,
    commentId: string,
    firstLine: string,
    getAuth: () => CommentApiAuth
): void => {
    const { accessToken, teamId } = getAuth();
    if (!host || !accessToken || !teamId) return;
    const objectId = host.surfaceType === 5 ? host.taskId : host.noteId;
    if (objectId === undefined) return;

    const key = `${teamId}:${host.surfaceType}:${objectId}:${commentId}`;
    const turn = (newest.get(key) ?? 0) + 1;
    newest.set(key, turn);
    const data = {
        surface_type: host.surfaceType,
        team_id: teamId,
        meta: host.surfaceType === 5 ? { taskId: objectId } : { noteId: objectId },
        comment_id: commentId,
        first_line: firstLine,
    };

    const send = (mayRetry: boolean) => (): Promise<void> => {
        const token = getAuth().accessToken;
        if (!token) return Promise.resolve();
        return axios
            .patch(`${v3ApiBaseURL()}/api/v3/activities/surface-comment/`, data, {
                headers: { Authorization: `Bearer ${token}` },
                withCredentials: true,
                timeout: TIMEOUT_MS,
            })
            .then(
                () => {},
                (error: AxiosError) => {
                    if (!mayRetry || !canPass(error)) return;
                    whenApiAnswers(() =>
                        setTimeout(() => inTurn(key, turn, send(false)), RETRY_AFTER_MS)
                    );
                }
            );
    };
    inTurn(key, turn, send(true));
};
