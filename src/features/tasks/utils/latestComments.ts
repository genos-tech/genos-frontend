import { TaskCommentProps } from "../../../types/tasks";

/** How many comments a task shows before "Older comments" is pressed. */
export const LATEST_COMMENTS = 3;

/**
 * The latest comments of a task, oldest first. A comment written after `openedAt` never pushes
 * one that is already on screen out of the list. Gives back the SAME array when nothing is left
 * out.
 */
export const latestComments = (comments: TaskCommentProps[], openedAt: number) => {
    let before = comments.length;
    while (before > 0 && Date.parse(comments[before - 1].tsSent) >= openedAt) before -= 1;
    const from = before - LATEST_COMMENTS;
    return from > 0 ? comments.slice(from) : comments;
};
