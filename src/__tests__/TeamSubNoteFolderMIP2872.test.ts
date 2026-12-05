import { describe, expect, it } from "vitest";

import { folderIdOfNote } from "../utils/note";

describe("folderIdOfNote", () => {
    const rows = [
        { noteId: 1, parentNoteId: null, folderId: 7 },
        { noteId: 2, parentNoteId: 1, folderId: null },
        { noteId: 3, parentNoteId: 2, folderId: null },
        { noteId: 4, parentNoteId: 5, folderId: null },
        { noteId: 5, parentNoteId: 4, folderId: null },
    ];

    it("gives a sub-note its root's folder", () => {
        expect(folderIdOfNote(rows, 1)).toBe(7);
        expect(folderIdOfNote(rows, 3)).toBe(7);
    });

    it("answers null for an unknown note or a looping chain", () => {
        expect(folderIdOfNote(rows, 99)).toBeNull();
        expect(folderIdOfNote(rows, 4)).toBeNull();
    });
});
