import {
    DefaultThreadStoreAuth,
    type CommentData,
    type ThreadData,
} from "@blocknote/core/comments";

/**
 * Who may delete a comment in a note or a task body (Ken, 2026-12-25; MIP-3825): somebody who may
 * edit it, every comment; somebody who may only view it, their own. The delete button follows this,
 * and genos-collab (`viewerComments.js`) holds a view-only connection to the same rule.
 *
 * `mayOnlyView` is asked each time: the server's answer comes after the editor is built.
 */
export class NoteCommentAuth extends DefaultThreadStoreAuth {
    private readonly me: string;
    private readonly mayOnlyView: () => boolean;

    constructor(me: string, mayOnlyView: () => boolean) {
        super(me, "editor");
        this.me = me;
        this.mayOnlyView = mayOnlyView;
    }

    canDeleteComment(comment: CommentData): boolean {
        return comment.userId === this.me || !this.mayOnlyView();
    }

    canDeleteThread(thread: ThreadData): boolean {
        return (
            !this.mayOnlyView() ||
            thread.comments.every((c) => c.userId === this.me || c.deletedAt !== undefined)
        );
    }
}
