// Who may delete a comment (Ken, 2026-12-25): an editor every one, a view-only person their own.
import { YjsThreadStore } from "@blocknote/core/yjs";
import { describe, expect, it } from "vitest";
import * as Y from "yjs";

import { NoteCommentAuth } from "../hooks/common/noteCommentAuth";

const body = [{ type: "paragraph", content: "hi" }];
const setUp = async () => {
    const doc = new Y.Doc();
    const store = (user: string, viewOnly: () => boolean) =>
        new YjsThreadStore(user, doc.getMap("threads"), new NoteCommentAuth(user, viewOnly));
    const sam = store("sam", () => false);
    const thread = await sam.createThread({ initialComment: { body } });
    let viewOnly = false;
    const me = store("me", () => viewOnly);
    const mine = await me.addComment({ threadId: thread.id, comment: { body } });
    viewOnly = true;
    return { me, sam, thread, mine, mayEdit: () => (viewOnly = false) };
};
const left = (s: YjsThreadStore) => [...s.getThreads().values()].flatMap((t) => t.comments);

describe("deleting comments", () => {
    it("lets a view-only person delete their own comment only", async () => {
        const { me, thread, mine } = await setUp();
        const [first, second] = left(me);
        expect(me.auth.canDeleteComment(first)).toBe(false);
        expect(me.auth.canDeleteComment(second)).toBe(true);
        expect(me.auth.canDeleteThread(me.getThread(thread.id))).toBe(false);
        await expect(
            me.deleteComment({ threadId: thread.id, commentId: first.id })
        ).rejects.toThrow();
        await me.deleteComment({ threadId: thread.id, commentId: mine.id });
        expect(left(me).map((c) => c.userId)).toEqual(["sam"]);
    });

    it("lets an editor delete every comment, as soon as they may edit", async () => {
        const { me, thread, mayEdit } = await setUp();
        mayEdit();
        expect(left(me).every((c) => me.auth.canDeleteComment(c))).toBe(true);
        await me.deleteThread({ threadId: thread.id });
        expect(left(me)).toEqual([]);
    });
});
