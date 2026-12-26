/**
 * A comment thread can hold an entry that is not a comment: the threads are written by browsers.
 * The editor library read every entry as one and threw, which failed the whole Notes page. Our
 * patch of `@blocknote/core` leaves such an entry out (MIP-3739).
 */
import { DefaultThreadStoreAuth } from "@blocknote/core/comments";
import { YjsThreadStore } from "@blocknote/core/yjs";
import { describe, expect, it } from "vitest";
import * as Y from "yjs";

const BROKEN: [string, () => unknown][] = [
    ["null", () => null],
    ["a string", () => "not a comment"],
    ["a plain object", () => ({ id: "p", userId: "u1" })],
    ["a map with no reactions", () => new Y.Map([["id", "m"]])],
    [
        "a map with a broken reaction",
        () =>
            new Y.Map<unknown>([
                ["id", "r"],
                ["userId", "u1"],
                ["createdAt", 1],
                ["updatedAt", 1],
                ["reactionsByUser", new Y.Map([["x", null]])],
            ]),
    ],
];

const body = [{ type: "paragraph", content: "hello" }];

const threadWith = async (entry: () => unknown, at: "first" | "last") => {
    const doc = new Y.Doc();
    const map = doc.getMap<unknown>("threads");
    const store = new YjsThreadStore("u1", map, new DefaultThreadStoreAuth("u1", "editor"));
    const { id } = await store.createThread({ initialComment: { body } });
    const comments = (map.get(id) as Y.Map<unknown>).get("comments") as Y.Array<unknown>;
    comments.insert(at === "first" ? 0 : comments.length, [entry()]);
    return { store, id, comments };
};

/** What the sidebar and a note's marks read, without the entry that is no comment. */
const commentIds = (store: YjsThreadStore, id: string) =>
    (store.getThreads().get(id)?.comments ?? [])
        .map((comment) => comment.id)
        .filter((commentId) => commentId !== "m" && commentId !== "r");

describe("a thread with an entry that is not a comment", () => {
    for (const [what, entry] of BROKEN) {
        for (const at of ["first", "last"] as const) {
            it(`is read, replied to, resolved and emptied with ${what} ${at}`, async () => {
                const { store, id, comments } = await threadWith(entry, at);
                const [first] = commentIds(store, id);
                expect(commentIds(store, id)).toHaveLength(1);
                expect(store.getThread(id).comments.length).toBeGreaterThan(0);

                const reply = await store.addComment({ threadId: id, comment: { body } });
                expect(commentIds(store, id)).toEqual([first, reply.id]);

                await store.resolveThread({ threadId: id });
                expect(store.getThread(id).resolved).toBe(true);
                // Nothing was taken out of the list.
                expect(comments.length).toBe(3);

                await store.updateComment({
                    threadId: id,
                    commentId: reply.id,
                    comment: { body },
                });
                await store.deleteComment({ threadId: id, commentId: reply.id });
                await store.deleteComment({ threadId: id, commentId: first });
                expect(commentIds(store, id).length).toBe(0);
            });
        }
    }

    it("reads a thread whose comment list is not a list as one with no comments", async () => {
        const doc = new Y.Doc();
        const map = doc.getMap<unknown>("threads");
        const store = new YjsThreadStore("u1", map, new DefaultThreadStoreAuth("u1", "editor"));
        const { id } = await store.createThread({ initialComment: { body } });
        (map.get(id) as Y.Map<unknown>).set("comments", "gone");

        expect(store.getThreads().get(id)!.comments).toEqual([]);
    });

    it("gives a comment whose text is not a list of blocks no text", async () => {
        for (const broken of ["plain words", [], 7]) {
            const doc = new Y.Doc();
            const map = doc.getMap<unknown>("threads");
            const store = new YjsThreadStore(
                "u1",
                map,
                new DefaultThreadStoreAuth("u1", "editor")
            );
            const { id } = await store.createThread({ initialComment: { body } });
            const comments = (map.get(id) as Y.Map<unknown>).get("comments") as Y.Array<unknown>;
            (comments.get(0) as Y.Map<unknown>).set("body", broken);

            // The editor cannot draw such a text: it would take the thread's box down with it.
            expect(store.getThreads().get(id)!.comments[0].body).toBeUndefined();
        }
    });
});
