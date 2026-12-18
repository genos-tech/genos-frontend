import { describe, expect, it } from "vitest";

import { MyNoteFolderProps, MyNoteMetaTreeNode, TaskNoteMetaProps } from "../types/notes";
import {
    buildFolderCrumbChain,
    buildMyNoteFolderForest,
    buildMyNoteTree,
    buildTaskNoteContextCrumbs,
    collectDescendantFolderIds,
    collectFolderAncestorIds,
} from "../utils/note";

const folder = (
    folderId: number,
    parentFolderId: number | null,
    name = `f${folderId}`
): MyNoteFolderProps => ({ folderId, parentFolderId, name });

const noteRoot = (
    noteId: number,
    folderId: number | null | undefined,
    children: MyNoteMetaTreeNode[] = []
): MyNoteMetaTreeNode => ({
    noteType: 1,
    noteId,
    parentNoteId: null,
    folderId,
    title: `n${noteId}`,
    tsUpdated: "2026-01-01T00:00:00Z",
    children,
});

describe("buildMyNoteFolderForest", () => {
    it("nests folders and attaches notes to their folder", () => {
        const folders = [folder(1, null, "B"), folder(2, 1, "child"), folder(3, null, "A")];
        const notes = [noteRoot(10, 1), noteRoot(11, 2), noteRoot(12, null)];

        const forest = buildMyNoteFolderForest(folders, notes);

        // Root folders sorted by name: A(3) then B(1).
        expect(forest.rootFolders.map((f) => f.folderId)).toEqual([3, 1]);
        const b = forest.rootFolders[1];
        expect(b.notes.map((n) => n.noteId)).toEqual([10]);
        expect(b.childFolders).toHaveLength(1);
        expect(b.childFolders[0].notes.map((n) => n.noteId)).toEqual([11]);
        expect(forest.rootNotes.map((n) => n.noteId)).toEqual([12]);
    });

    it("surfaces orphans at root (self-healing)", () => {
        // Folder 2's parent (99) doesn't exist; note 10's folder (77)
        // doesn't exist either — both must surface at root instead of
        // disappearing.
        const folders = [folder(2, 99)];
        const notes = [noteRoot(10, 77)];

        const forest = buildMyNoteFolderForest(folders, notes);

        expect(forest.rootFolders.map((f) => f.folderId)).toEqual([2]);
        expect(forest.rootNotes.map((n) => n.noteId)).toEqual([10]);
    });

    it("attaches a note by its ROOT node only — children ride along", () => {
        // Child note has no folderId of its own; it must stay nested
        // under its parent inside the folder, not escape to root.
        const roots = buildMyNoteTree([
            {
                noteType: 1,
                noteId: 1,
                parentNoteId: null,
                folderId: 5,
                title: "root",
                tsUpdated: "",
            },
            {
                noteType: 1,
                noteId: 2,
                parentNoteId: 1,
                folderId: null,
                title: "child",
                tsUpdated: "",
            },
        ]);
        const forest = buildMyNoteFolderForest([folder(5, null)], roots);

        expect(forest.rootNotes).toHaveLength(0);
        const filed = forest.rootFolders[0].notes;
        expect(filed.map((n) => n.noteId)).toEqual([1]);
        expect(filed[0].children.map((n) => n.noteId)).toEqual([2]);
    });
});

describe("collectFolderAncestorIds", () => {
    const folders = [folder(1, null), folder(2, 1), folder(3, 2)];

    it("returns the chain nearest-first", () => {
        expect(collectFolderAncestorIds(folders, 3)).toEqual([3, 2, 1]);
    });

    it("handles null and unknown ids", () => {
        expect(collectFolderAncestorIds(folders, null)).toEqual([]);
        expect(collectFolderAncestorIds(folders, 42)).toEqual([]);
    });

    it("terminates on cycle-corrupt input", () => {
        const corrupt = [folder(1, 2), folder(2, 1)];
        expect(collectFolderAncestorIds(corrupt, 1)).toEqual([1, 2]);
    });
});

describe("buildFolderCrumbChain", () => {
    const folders = [folder(1, null, "A"), folder(2, 1, "B"), folder(3, 2, "C")];

    it("resolves outermost-first {folderId, name} crumbs", () => {
        // Note filed in the deepest folder (3) → full ancestry, top-down.
        expect(buildFolderCrumbChain(folders, 3)).toEqual([
            { folderId: 1, name: "A" },
            { folderId: 2, name: "B" },
            { folderId: 3, name: "C" },
        ]);
    });

    it("returns a single crumb for a root folder", () => {
        expect(buildFolderCrumbChain(folders, 1)).toEqual([{ folderId: 1, name: "A" }]);
    });

    it("yields [] for folder-less and unknown folderIds (shared-note safety)", () => {
        // null → no folder; 42 (not in this user's list, e.g. a shared
        // note's owner-folder) → dropped, so no cross-user name leak.
        expect(buildFolderCrumbChain(folders, null)).toEqual([]);
        expect(buildFolderCrumbChain(folders, undefined)).toEqual([]);
        expect(buildFolderCrumbChain(folders, 42)).toEqual([]);
    });
});

describe("buildTaskNoteContextCrumbs", () => {
    const meta = (over: Partial<TaskNoteMetaProps>): TaskNoteMetaProps => ({
        noteType: 2,
        noteId: 1,
        parentNoteId: null,
        projectId: 10,
        projectName: "Q2 Roadmap",
        taskId: 20,
        taskTitle: "Synthesize interviews",
        title: "note",
        tsUpdated: "2026-01-01T00:00:00Z",
        ...over,
    });

    const labels = (crumbs: { label: string; kind: string }[]) =>
        crumbs.map((c) => `${c.kind}:${c.label}`);

    it("inserts the milestone between project and task (the reported gap)", () => {
        expect(
            labels(
                buildTaskNoteContextCrumbs(
                    meta({ milestoneId: 5, milestoneTitle: "Q2 Discovery Sprint" })
                )
            )
        ).toEqual([
            "project:Q2 Roadmap",
            "milestone:Q2 Discovery Sprint",
            "task:Synthesize interviews",
        ]);
    });

    it("names the sidebar folder of each task level (MIP-3296)", () => {
        const crumbs = buildTaskNoteContextCrumbs(
            meta({
                milestoneId: 5,
                milestoneTitle: "M",
                parentTaskId: 15,
                parentTaskTitle: "Parent",
                parentTaskIsMilestone: false,
            })
        );
        expect(crumbs.map((c) => c.folderTaskId)).toEqual([undefined, undefined, 15, 20]);
    });

    it("uses the milestone's backing task as its folder when the note says which", () => {
        const crumbs = buildTaskNoteContextCrumbs(
            meta({
                milestoneId: 5,
                milestoneTitle: "M",
                parentTaskId: 99,
                parentTaskIsMilestone: true,
            })
        );
        expect(crumbs[1].folderTaskId).toBe(99);
    });

    it("omits the milestone for a loose task", () => {
        expect(labels(buildTaskNoteContextCrumbs(meta({})))).toEqual([
            "project:Q2 Roadmap",
            "task:Synthesize interviews",
        ]);
    });

    it("stops at the milestone when the note's task IS the milestone", () => {
        expect(
            labels(
                buildTaskNoteContextCrumbs(
                    meta({
                        isMilestone: true,
                        milestoneId: 5,
                        milestoneTitle: "Q2 Discovery Sprint",
                    })
                )
            )
        ).toEqual(["project:Q2 Roadmap", "milestone:Q2 Discovery Sprint"]);
    });

    it("nests a subtask under its parent task", () => {
        expect(
            labels(
                buildTaskNoteContextCrumbs(
                    meta({
                        milestoneId: 5,
                        milestoneTitle: "M",
                        parentTaskId: 19,
                        parentTaskTitle: "Parent task",
                    })
                )
            )
        ).toEqual([
            "project:Q2 Roadmap",
            "milestone:M",
            "task:Parent task",
            "task:Synthesize interviews",
        ]);
    });

    it("skips the parent crumb when the parent is the milestone backing task", () => {
        expect(
            labels(
                buildTaskNoteContextCrumbs(
                    meta({
                        milestoneId: 5,
                        milestoneTitle: "M",
                        parentTaskId: 18,
                        parentTaskTitle: "Milestone task",
                        parentTaskIsMilestone: true,
                    })
                )
            )
        ).toEqual(["project:Q2 Roadmap", "milestone:M", "task:Synthesize interviews"]);
    });

    describe("with `ancestors` (MIP-1667)", () => {
        const a = (taskId: number, title: string, isMilestone = false) => ({
            taskId,
            title,
            displayId: `QR-${taskId}`,
            isMilestone,
        });

        it("lists every task above, from the milestone down, at any depth", () => {
            expect(
                labels(
                    buildTaskNoteContextCrumbs(
                        meta({
                            milestoneId: 5,
                            milestoneTitle: "M",
                            ancestors: [a(1, "M", true), a(2, "Grandparent"), a(3, "Parent")],
                        })
                    )
                )
            ).toEqual([
                "project:Q2 Roadmap",
                "milestone:M",
                "task:Grandparent",
                "task:Parent",
                "task:Synthesize interviews",
            ]);
        });

        it("has the milestone once, from the chain, not from milestoneId too", () => {
            const crumbs = buildTaskNoteContextCrumbs(
                meta({ milestoneId: 5, milestoneTitle: "M", ancestors: [a(1, "M", true)] })
            );
            expect(crumbs.filter((c) => c.kind === "milestone")).toHaveLength(1);
        });

        it("keeps the milestone crumb when the chain does not reach the milestone", () => {
            expect(
                labels(
                    buildTaskNoteContextCrumbs(
                        meta({ milestoneId: 5, milestoneTitle: "M", ancestors: [a(2, "Parent")] })
                    )
                )
            ).toEqual([
                "project:Q2 Roadmap",
                "milestone:M",
                "task:Parent",
                "task:Synthesize interviews",
            ]);
        });

        it("is the project and the task for a task with nothing above it", () => {
            expect(labels(buildTaskNoteContextCrumbs(meta({ ancestors: [] })))).toEqual([
                "project:Q2 Roadmap",
                "task:Synthesize interviews",
            ]);
        });

        it("still stops at the milestone for the milestone's own note", () => {
            expect(
                labels(
                    buildTaskNoteContextCrumbs(
                        meta({
                            isMilestone: true,
                            milestoneId: 5,
                            milestoneTitle: "M",
                            ancestors: [],
                        })
                    )
                )
            ).toEqual(["project:Q2 Roadmap", "milestone:M"]);
        });
    });

    it("falls back to #ids and returns [] for a missing root", () => {
        expect(buildTaskNoteContextCrumbs(null)).toEqual([]);
        expect(
            labels(
                buildTaskNoteContextCrumbs(
                    meta({ projectName: undefined, taskTitle: undefined, displayId: null })
                )
            )
        ).toEqual(["project:#10", "task:#20"]);
    });
});

describe("collectDescendantFolderIds", () => {
    const folders = [folder(1, null), folder(2, 1), folder(3, 2), folder(4, null)];

    it("includes self and the whole subtree", () => {
        expect([...collectDescendantFolderIds(folders, 1)].sort()).toEqual([1, 2, 3]);
    });

    it("leaf folder returns only itself", () => {
        expect([...collectDescendantFolderIds(folders, 4)]).toEqual([4]);
    });

    it("terminates on cycle-corrupt input", () => {
        const corrupt = [folder(1, 2), folder(2, 1)];
        expect([...collectDescendantFolderIds(corrupt, 1)].sort()).toEqual([1, 2]);
    });
});
