/**
 * MIP-2887. A task or chat note moved to another place leaves a parent that stays behind, as the
 * server does (MIP-2882); before, the sidebar kept nesting it under the old parent until a reload.
 */
import { describe, expect, it } from "vitest";

import { collectNoteDescendantIds, parentAfterMove } from "../utils/note";

const notes = [
    { noteId: 1, parentNoteId: null, taskId: 10 },
    { noteId: 2, parentNoteId: 1, taskId: 10 },
    { noteId: 3, parentNoteId: 2, taskId: 10 },
    { noteId: 4, parentNoteId: null, taskId: 20 },
];

describe("parentAfterMove", () => {
    it("drops a parent that stays on the old task", () => {
        expect(parentAfterMove(notes, 2, (n) => n.taskId === 20)).toBeNull();
    });

    it("keeps a parent that is on the target task", () => {
        const moved = [...notes, { noteId: 5, parentNoteId: 4, taskId: 10 }];
        expect(parentAfterMove(moved, 5, (n) => n.taskId === 20)).toBe(4);
    });

    it("keeps no parent for a root note", () => {
        expect(parentAfterMove(notes, 1, (n) => n.taskId === 20)).toBeNull();
    });

    it("drops a parent the list does not hold", () => {
        expect(parentAfterMove([{ noteId: 9, parentNoteId: 99 }], 9, () => true)).toBeNull();
    });

    it("the old parent has no child left once the moved note and its subtree are patched", () => {
        const affected = collectNoteDescendantIds(notes, 2);
        const rootParent = parentAfterMove(notes, 2, (n) => n.taskId === 20);
        const after = notes.map((n) =>
            affected.has(n.noteId)
                ? { ...n, taskId: 20, parentNoteId: n.noteId === 2 ? rootParent : n.parentNoteId }
                : n
        );
        expect(after.some((n) => n.parentNoteId === 1)).toBe(false);
        // The subtree keeps its own shape.
        expect(after.find((n) => n.noteId === 3)?.parentNoteId).toBe(2);
    });
});
