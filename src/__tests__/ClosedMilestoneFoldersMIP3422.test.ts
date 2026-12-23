/**
 * MIP-3422. Closed and Rejected milestone folders are hidden in the Task Notes sidebar by default.
 * Only milestone FOLDERS are hidden: a Closed task inside an open milestone stays. A finished
 * milestone that holds the open note stays, so a link, a search or a chip still lands on it. An API
 * that sends no status hides nothing.
 */
import { afterEach, describe, expect, it } from "vitest";

import type { TaskNoteMetaTreeNode } from "../features/notes/common/types/noteTypes";
import {
    readShowClosedMilestones,
    writeShowClosedMilestones,
} from "../features/notes/common/utils/closedMilestonesPref";
import {
    buildTaskFolders,
    hideFinishedMilestoneFolders,
} from "../features/notes/common/utils/taskNoteFolders";
import type { TaskNoteAncestor } from "../types/notes";

const LABELS = { project: (id: number) => `Project ${id}`, task: (id: number) => `Task ${id}` };

let nextNote = 100;
const ms = (taskId: number, title: string, status?: string): TaskNoteAncestor => ({
    taskId,
    title,
    displayId: `QR-${taskId}`,
    isMilestone: true,
    status,
});
const note = (
    taskId: number,
    title: string,
    ancestors: TaskNoteAncestor[],
    extra: Partial<TaskNoteMetaTreeNode> = {}
): TaskNoteMetaTreeNode =>
    ({
        noteType: 2,
        noteId: (nextNote += 1),
        title: `Note on ${title}`,
        children: [],
        projectId: 1,
        projectName: "Roadmap",
        taskId,
        taskTitle: title,
        displayId: `QR-${taskId}`,
        ancestors,
        ...extra,
    }) as TaskNoteMetaTreeNode;

const titles = (list: { title: string }[]) => list.map((f) => f.title);
const folders = (notes: TaskNoteMetaTreeNode[]) =>
    buildTaskFolders(notes, LABELS).flatMap((p) => p.folders);

describe("hideFinishedMilestoneFolders", () => {
    const closed = ms(10, "Old", "Closed");
    const rejected = ms(20, "Dropped", "Rejected");
    const open = ms(30, "Now", "WIP");
    const notes = () => [
        note(11, "A", [closed]),
        note(21, "B", [rejected]),
        note(31, "C", [open]),
        // a Closed task in the open milestone is not a milestone folder
        note(32, "Done task", [open], { taskStatus: "Closed" }),
    ];

    it("hides Closed and Rejected milestone folders with what is inside, and counts them", () => {
        const out = hideFinishedMilestoneFolders(folders(notes()), undefined);
        expect(titles(out.folders)).toEqual(["Now"]);
        expect(out.finished).toBe(2);
        expect(titles(out.folders[0].children)).toEqual(["C", "Done task"]);
    });

    it("hides a milestone whose own note says it is Closed (the note's own task)", () => {
        const own = note(40, "Own", [], { isMilestone: true, taskStatus: "Closed" });
        const out = hideFinishedMilestoneFolders(folders([own]), undefined);
        expect(out.folders).toEqual([]);
        expect(out.finished).toBe(1);
    });

    it("keeps a finished milestone that holds the open note", () => {
        const list = notes();
        const out = hideFinishedMilestoneFolders(folders(list), list[0].noteId);
        expect(titles(out.folders).sort()).toEqual(["Now", "Old"]);
        expect(out.finished).toBe(2);
    });

    it("hides nothing when the API sends no status", () => {
        const none = [note(11, "A", [ms(10, "Old")]), note(21, "B", [ms(20, "Drop")])];
        const out = hideFinishedMilestoneFolders(folders(none), undefined);
        expect(titles(out.folders)).toEqual(["Old", "Drop"]);
        expect(out.finished).toBe(0);
    });

    it("never hides a plain task folder, whatever its status", () => {
        const task = note(50, "T", [{ ...ms(51, "Parent", "Closed"), isMilestone: false }]);
        expect(hideFinishedMilestoneFolders(folders([task]), undefined).finished).toBe(0);
    });
});

describe("the remembered choice", () => {
    afterEach(() => localStorage.clear());

    it("is off by default, and remembered once on", () => {
        expect(readShowClosedMilestones()).toBe(false);
        writeShowClosedMilestones(true);
        expect(readShowClosedMilestones()).toBe(true);
        writeShowClosedMilestones(false);
        expect(readShowClosedMilestones()).toBe(false);
    });
});
