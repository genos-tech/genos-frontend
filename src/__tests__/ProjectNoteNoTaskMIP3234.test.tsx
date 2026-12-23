/**
 * A project note that belongs to no task (MIP-3234): Claude saves one in a project that has no
 * task for it. Nothing may stand between the project and the note, and no address may name a task.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { HashMentionDataProvider, type HashMentionData } from "../context/HashMentionDataContext";
import { useAgentMentionSources } from "../features/agentQA/mentions/useAgentMentionSources";
import { ChildNoteCreator } from "../features/notes/chat-notes/components/ChildNoteCreator";
import {
    notePathForOpenNote,
    parseNoteRoute,
} from "../features/notes/common/hooks/useNoteRouting";
import {
    buildTaskNoteDestinations,
    projectNoteDestination,
} from "../features/notes/common/services/noteImportDestinations";
import type { TaskNoteMetaTreeNode } from "../features/notes/common/types/noteTypes";
import { notePathFor } from "../features/notes/common/utils/noteTarget";
import { buildTaskFolders } from "../features/notes/common/utils/taskNoteFolders";
import { getMessages } from "../i18n";
import type { TaskNoteMetaProps } from "../types/notes";
import { canonicalSpotlightHref } from "../utils/canonicalSpotlightHref";
import { entityRefToHref } from "../utils/entityHref";
import { buildTaskNoteContextCrumbs, taskNotePath } from "../utils/note";
import { parseInternalUrl } from "../utils/parseInternalUrl";

const projectNote: TaskNoteMetaProps = {
    noteType: 2,
    noteId: 7,
    parentNoteId: null,
    projectId: 15,
    taskId: null,
    projectName: "Billing launch",
    ancestors: [],
    title: "Decision: launch on January 15",
    tsUpdated: "2026-12-13T00:00:00Z",
};
const PATH = "/workspace/notes/task/project/15/note/7";

describe("the header crumbs", () => {
    it("are the project alone, with or without `ancestors`", () => {
        const { ancestors: _ancestors, ...older } = projectNote;
        for (const root of [projectNote, older]) {
            expect(buildTaskNoteContextCrumbs(root).map((c) => c.label)).toEqual([
                "Billing launch",
            ]);
        }
    });
});

describe("the sidebar", () => {
    it("files the note in its project, not in a task folder", () => {
        const node = { ...projectNote, children: [] } as TaskNoteMetaTreeNode;
        const [project] = buildTaskFolders([node], {
            project: (id) => `Project ${id}`,
            task: (id) => `Task #${id}`,
        });
        expect(project.notes.map((n) => n.noteId)).toEqual([7]);
        expect(project.folders).toEqual([]);
    });

    it("offers a sub-note under it, filed in the project with no task", () => {
        const create = vi.fn();
        const { getByText } = render(
            <CssVarsProvider>
                <ChildNoteCreator
                    node={{ ...projectNote, children: [] } as TaskNoteMetaTreeNode}
                    useNM={{ handleCreateNewTaskNote: create } as never}
                />
            </CssVarsProvider>
        );
        fireEvent.click(getByText(getMessages().notes.sidebar.addSubNote));
        expect(create).toHaveBeenCalledWith(7, 15, null);
    });

    it("is no destination for moving or importing a note", () => {
        expect(buildTaskNoteDestinations([projectNote], getMessages())).toEqual([]);
    });

    it("lets an import that starts on it file beside it, in the project", () => {
        expect(projectNoteDestination(15, [projectNote], getMessages())).toEqual({
            key: "15-null",
            projectId: 15,
            taskId: null,
            label: "Billing launch",
        });
    });
});

describe("its address", () => {
    it("has no task segment and keeps one for a task's note", () => {
        expect(taskNotePath(15, null, 7)).toBe(PATH);
        expect(taskNotePath(15, 42, 7)).toBe("/workspace/notes/task/project/15/task/42/note/7");
    });

    it("is written the same way by every builder", () => {
        expect(
            notePathForOpenNote({
                currentNoteType: 2,
                currentTaskNote: projectNote as never,
                currentMyNote: null,
                currentChatNote: null,
            })
        ).toBe(PATH);
        const host = { noteType: 2, noteId: 7, commentHost: { surfaceType: 7, projectId: 15 } };
        expect(notePathFor(host as Parameters<typeof notePathFor>[0], "/workspace/tasks")).toBe(
            PATH
        );
        expect(
            entityRefToHref({
                entityType: "note",
                noteKind: "task",
                projectId: "15",
                taskId: "",
                noteId: "7",
            })
        ).toBe(PATH);
        expect(
            canonicalSpotlightHref({
                entity_type: "note",
                note_type: "task",
                note_id: "7",
                project_id: "15",
                task_id: null,
            } as never)
        ).toBe(PATH);
    });

    it("opens the note again", () => {
        expect(parseNoteRoute(PATH)).toMatchObject({ noteType: "task", projectId: 15, noteId: 7 });
        expect(parseInternalUrl(PATH)).toEqual({
            kind: "taskNote",
            projectId: 15,
            taskId: null,
            noteId: 7,
        });
    });
});

describe("the Genos AI mention list (MIP-3249)", () => {
    it("links a project note", () => {
        const data = {
            tasks: [],
            notes: [{ kind: "task", noteId: 7, title: "Decision", projectId: 15, taskId: null }],
            chats: [],
            allChats: [],
            projects: [],
            todoGroups: [],
            myself: { teamId: "t" },
            refresh: () => {},
        } as unknown as HashMentionData;
        const { result } = renderHook(() => useAgentMentionSources({ membersOverride: [] }), {
            wrapper: ({ children }: { children: React.ReactNode }) => (
                <HashMentionDataProvider value={data}>{children}</HashMentionDataProvider>
            ),
        });
        expect(JSON.stringify(result.current)).toContain(PATH);
    });
});
