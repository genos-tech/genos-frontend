/**
 * MIP-3049: on the Notes page, the task note header's "Open task" button opened the wrong preview.
 *
 * The preview pane is a task OR a milestone, and its state is shared with the Tasks page. A
 * milestone preview opened earlier leaves `currentPreviewKind` at "milestone" (or the id of a
 * milestone's backing task selected), so the panel drew that milestone instead of the note's task,
 * on every click, until the milestone preview was closed. The button now SELECTS the note's task
 * (`setCurrentPreviewTaskId`, which resets the kind and the milestone id), as every other
 * "open task" entry point does.
 *
 * MIP-3051: the same click asked the server for the note's task in the OPEN project (the preview
 * pane loads the selected task in it), so a note whose task sits in another project got a 400 and
 * "That request couldn't be completed" on every click. The button now selects the note's project
 * first, as Recents and the chat bubbles do.
 *
 * The real `TaskNoteMain` runs; its children and the loader hook are stubs. What is pinned is what
 * the button does to the shared preview state. The state's own reset is `useTaskManagement`'s
 * (`setCurrentPreviewTaskId`); that it ends in the right preview is shown in a real browser.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskNoteMain } from "../features/notes/task-notes/components/TaskNoteMain";
import type { UserProps } from "../types/admin";

const loader = vi.hoisted(() => ({
    currentTask: { id: 5 } as { id: number } | undefined,
    setPreviewTask: vi.fn(),
}));
vi.mock("../features/notes/common/hooks/useTaskPreview", () => ({
    useTaskPreview: () => ({
        currentTask: loader.currentTask,
        setPreviewTask: loader.setPreviewTask,
    }),
}));
vi.mock("../features/notes/common/components/NoteHeaderActions", () => ({
    NoteHeaderActions: ({ onOpenTask }: { onOpenTask: () => void }) => (
        <button data-testid="open-task" onClick={onOpenTask} />
    ),
}));
vi.mock("../features/notes/common/components/NoteTabStrip", () => ({ NoteTabStrip: () => null }));
vi.mock("../features/notes/task-notes/components/TaskNoteHeader", () => ({
    TaskNoteHeader: () => null,
}));
vi.mock("../features/notes/task-notes/modals/ModalDeleteTaskNote", () => ({
    ModalDeleteTaskNote: () => null,
}));
vi.mock("../features/notes/task-notes/components/autocompletes/ACTaskNotes", () => ({
    ACTaskNotes: () => null,
}));
vi.mock("../features/notes/task-notes/components/TaskNoteEditorPanel", () => ({
    TaskNoteEditorPanel: () => null,
}));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => false }));

const note = { noteId: 19, projectId: 7, taskId: 42, title: "Probe" };

// Every setter of the preview state, in the order it was called.
const calls: string[] = [];
const makeTM = () => {
    const rec =
        (name: string) =>
        (...args: unknown[]) =>
            calls.push(`${name}(${args.map((a) => JSON.stringify(a)).join(",")})`);
    return {
        setCurrentPreviewTaskId: vi.fn(rec("setCurrentPreviewTaskId")),
        setCurrentPreviewTask: vi.fn(rec("setCurrentPreviewTask")),
        isTaskPreviewVisible: false,
        isCreatingTask: { flag: false },
    };
};
// The project manager: `open` is the open project's id, `listed` the team's project ids.
const makePM = (open: number | null, listed: number[] = [7, 9]) => ({
    currentProject: open == null ? null : { projectId: open, projectName: `P${open}` },
    teamProjects: listed.map((projectId) => ({ projectId, projectName: `P${projectId}` })),
    setCurrentProject: vi.fn((p: { projectId: number } | null) =>
        calls.push(`setCurrentProject(${p?.projectId})`)
    ),
});
const makeNM = (current: typeof note | null = note) => ({
    currentTaskNote: current,
    setIsTaskVisibleInNote: vi.fn((v: boolean) => calls.push(`setIsTaskVisibleInNote(${v})`)),
    tabsApi: { tabs: [], switchTab: vi.fn(), closeTab: vi.fn() },
    selectedTabIndex: 0,
    tabItems: [],
    isTaskNotePaneVisible: false,
});

const mount = (
    nm: ReturnType<typeof makeNM>,
    tm: ReturnType<typeof makeTM>,
    pm: ReturnType<typeof makePM> = makePM(7)
) =>
    render(
        <CssVarsProvider>
            <TaskNoteMain
                isInTaskPage={false}
                myself={{ teamId: "t1", userId: "u1" } as unknown as UserProps}
                setMyself={vi.fn()}
                socket={null}
                useCM={{} as never}
                useNM={nm as never}
                usePM={pm as never}
                useTEM={{} as never}
                useTM={tm as never}
                useUISM={{} as never}
            />
        </CssVarsProvider>
    );

beforeEach(() => {
    calls.length = 0;
    loader.currentTask = { id: 5 };
    loader.setPreviewTask.mockReset().mockImplementation(async () => {
        calls.push("setPreviewTask");
    });
});
afterEach(cleanup);

describe("the task note header's Open task button", () => {
    it("selects the note's task, which resets the preview kind and the milestone id", () => {
        const tm = makeTM();
        mount(makeNM(), tm);
        fireEvent.click(screen.getByTestId("open-task"));
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledWith(42);
    });

    it("publishes the loaded task, reloads it, and shows the pane, after selecting the task", () => {
        const nm = makeNM();
        const tm = makeTM();
        mount(nm, tm);
        fireEvent.click(screen.getByTestId("open-task"));
        expect(loader.setPreviewTask).toHaveBeenCalledWith(7, 42);
        expect(nm.setIsTaskVisibleInNote).toHaveBeenCalledWith(true);
        // The selection comes first: it must not clear the task object published after it.
        expect(calls[0]).toBe("setCurrentPreviewTaskId(42)");
        expect(calls).toContain('setCurrentPreviewTask({"id":5})');
        expect(calls.indexOf("setCurrentPreviewTaskId(42)")).toBeLessThan(
            calls.indexOf('setCurrentPreviewTask({"id":5})')
        );
    });

    it("selects the task on every click, not only the first (the second click used to do nothing)", () => {
        const tm = makeTM();
        mount(makeNM(), tm);
        fireEvent.click(screen.getByTestId("open-task"));
        fireEvent.click(screen.getByTestId("open-task"));
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledTimes(2);
    });

    it("opens the pane even before the task has loaded: the loader publishes it when it lands", () => {
        loader.currentTask = undefined;
        const nm = makeNM();
        const tm = makeTM();
        mount(nm, tm);
        fireEvent.click(screen.getByTestId("open-task"));
        expect(tm.setCurrentPreviewTask).not.toHaveBeenCalled();
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledWith(42);
        expect(loader.setPreviewTask).toHaveBeenCalledWith(7, 42);
        expect(nm.setIsTaskVisibleInNote).toHaveBeenCalledWith(true);
    });
});

describe("the task note header's Open task button, when the note's task is in another project (MIP-3051)", () => {
    it("selects the note's project BEFORE the task, so the pane loads the task in its own project", () => {
        const pm = makePM(9); // the Tasks page has project 9 open; the note's task is in project 7
        mount(makeNM(), makeTM(), pm);
        fireEvent.click(screen.getByTestId("open-task"));
        expect(pm.setCurrentProject).toHaveBeenCalledTimes(1);
        expect(pm.setCurrentProject.mock.calls[0]?.[0]).toMatchObject({ projectId: 7 });
        expect(calls.indexOf("setCurrentProject(7)")).toBeGreaterThanOrEqual(0);
        expect(calls.indexOf("setCurrentProject(7)")).toBeLessThan(
            calls.indexOf("setCurrentPreviewTaskId(42)")
        );
    });

    it("leaves the open project alone when it is already the note's project", () => {
        const pm = makePM(7);
        mount(makeNM(), makeTM(), pm);
        fireEvent.click(screen.getByTestId("open-task"));
        expect(pm.setCurrentProject).not.toHaveBeenCalled();
    });

    it("takes the project from the task the header loaded when the team's list does not hold it", () => {
        loader.currentTask = {
            id: 5,
            project: { projectId: 7, projectName: "Shared", projectTags: [] },
        } as never;
        const pm = makePM(9, [9]); // project 7 is not in the list (e.g. shared from another team)
        mount(makeNM(), makeTM(), pm);
        fireEvent.click(screen.getByTestId("open-task"));
        expect(pm.setCurrentProject.mock.calls[0]?.[0]).toMatchObject({
            projectId: 7,
            projectName: "Shared",
        });
    });

    it("still opens the task when the note's project is known from neither (nothing to select)", () => {
        const pm = makePM(9, [9]);
        const tm = makeTM();
        mount(makeNM(), tm, pm);
        fireEvent.click(screen.getByTestId("open-task"));
        expect(pm.setCurrentProject).not.toHaveBeenCalled();
        expect(tm.setCurrentPreviewTaskId).toHaveBeenCalledWith(42);
    });

    it("selects the project on every click, not only the first, while it is not the open one", () => {
        const pm = makePM(9);
        mount(makeNM(), makeTM(), pm);
        fireEvent.click(screen.getByTestId("open-task"));
        fireEvent.click(screen.getByTestId("open-task"));
        // The mock does not move `currentProject`, so the second click is still "another project".
        expect(pm.setCurrentProject).toHaveBeenCalledTimes(2);
    });
});
