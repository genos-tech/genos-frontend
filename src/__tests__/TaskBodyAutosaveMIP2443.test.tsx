/**
 * MIP-2443: the task body kept half a sentence. The browser showed "…but it must be visually
 * improved.", `TaskMaster.content` stopped at "…but it must ", and nothing was saved again.
 *
 * The autosave PUT carries the body as it was when it started; when it came back it cleared the
 * "edited" flag, so words typed meanwhile (or still in the editor's debounce) were never sent. The
 * same route lost words when a save failed, when the preview closed or changed task within the
 * debounce, and when a reload of the same task landed first.
 *
 * The REAL `TaskPreview` and save hook are mounted. The body editor is a stub with the real one's
 * timing: a keystroke marks the body edited at once, its text reaches the host only on `sync` (the
 * debounce) or a flush. The PUT is answered by the test.
 */
import { act, useState } from "react";
import type { PartialBlock } from "@blocknote/core";
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskPreview } from "../features/tasks/components/contents/TaskPreview";
import { loadSpecificTask } from "../features/tasks/services/loadSpecificTask";
import {
    forgetTaskBodySaves,
    keepUnsavedBody,
    resumeKeepingUnsavedBodies,
    settleUnsavedBody,
    trackTaskBodySave,
    UNSAVED_TASK_BODY_PREFIX,
} from "../features/tasks/services/unsavedTaskBody";
import type { TaskProps } from "../types/tasks";
import { clearSignOutLocalStorage } from "../utils/signOutLeftovers";

type Put = {
    id: number;
    text: string;
    files: number[];
    ok: () => void;
    fail: (retry: boolean) => void;
};
const net = vi.hoisted(() => ({ puts: [] as Put[] }));
/** The unsaved-body repair's own PUT. */
const repairs = vi.hoisted(
    () => [] as { sent: string[]; id: number; text: string; ok: () => void }[]
);
/** What the preview hands the body block. */
type BodyProps = {
    body: { text: string }[] | null;
    setBody: (body: unknown[]) => void;
    setTaskBodyEdited: (value: boolean) => void;
    setTaskBodySaved: (value: boolean) => void;
    flushRef?: { current: (() => void) | null };
};
/** What the stubs read from the arguments the app calls them with. */
type SentTask = {
    id: number;
    body?: { text: string }[];
    attachments?: { attachment_id: number }[];
};
type SaveOptions = { onNotSaved?: (retry: boolean) => void };
type MilestoneInput = { milestoneId: number; description: { text: string }[] };
type MilestoneOpts = { refusal?: SaveOptions };
const editor = vi.hoisted(() => ({
    text: "",
    pending: false,
    props: null as unknown,
}));
const doc = vi.hoisted(() => (text: string) => [{ type: "paragraph", text }]);

vi.mock("../features/tasks/services/sendUpdatedSpecificTask", () => ({
    sendUpdatedSpecificTask: vi.fn(
        (...args: unknown[]) =>
            new Promise((resolve) => {
                const task = args[2] as SentTask;
                net.puts.push({
                    id: task.id,
                    text: task.body?.[0]?.text ?? "",
                    files: (task.attachments ?? []).map((a) => a.attachment_id),
                    ok: () => resolve([]),
                    fail: (retry) => {
                        (args[6] as SaveOptions | undefined)?.onNotSaved?.(retry);
                        resolve(undefined);
                    },
                });
            })
    ),
}));

vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({
        get: () => new Promise(() => undefined),
        put: (_url: string, data: { task_id: number; content: { text: string }[] }) =>
            new Promise((resolve) => {
                repairs.push({
                    sent: Object.keys(data).sort(),
                    id: data.task_id,
                    text: data.content[0].text,
                    ok: () => resolve({ data: {} }),
                });
            }),
    }),
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "test-token" }),
}));
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: vi.fn(async () => undefined),
    cacheFullTask: vi.fn(async () => undefined),
}));
vi.mock("../features/integrations/services/github", () => ({
    tryLoadLinkedBranches: vi.fn(async () => null),
    tryLoadLinkedPulls: vi.fn(async () => null),
}));
vi.mock("../features/integrations/services/prStatusCache", () => ({
    getCachedOrFetchPrStatus: vi.fn(async () => null),
}));

const sync = (props = editor.props as BodyProps) => {
    if (!editor.pending) return;
    editor.pending = false;
    props.setBody(doc(editor.text));
};
vi.mock("../features/tasks/components/contents/base/TaskBodyBlock", async () => {
    const { useEffect } = await import("react");
    return {
        TaskBodyBlock: function BodyStub(p: BodyProps) {
            editor.props = p;
            // Bound to this instance and gone with it, as the real editor's flush is.
            useEffect(() => {
                const ref = p.flushRef;
                if (!ref) return;
                ref.current = () => sync(p);
                return () => {
                    ref.current = null;
                };
            });
            return null;
        },
    };
});

// -------------------------------------------------------- stubbed leaves --

/** The header's close button. */
const header = vi.hoisted(() => ({ close: () => undefined as void, hidden: 0 }));
vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: (p: { setTaskClosed?: (value: boolean) => void }) => {
        header.close = () => p.setTaskClosed?.(true);
        return null;
    },
}));
vi.mock("../features/tasks/components/contents/base/TaskCustomBarBlock", () => ({
    TaskCustomBarBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskTabBlock", () => ({
    TaskTabBlock: () => null,
}));
vi.mock("../features/tasks/diagram/components/LazyTaskDiagram", () => ({
    LazyTaskDiagram: () => null,
}));
vi.mock("../features/integrations/components/LinkedPrCard", () => ({
    LinkedPrCard: () => null,
}));
vi.mock("../components/ui/avatars/avatarWithStatus", () => ({ AvatarWithStatus: () => null }));
vi.mock("../features/tasks/sprint-milestone/components/MilestoneFolderPicker", () => ({
    MilestoneFolderPicker: () => null,
}));
vi.mock("../features/tasks/sprint-milestone/components/SprintMilestonePicker", () => ({
    SprintMilestonePicker: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACProjectTags", () => ({
    ACProjectTags: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskEffortLevel", () => ({
    ACTaskEffortLevel: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskPriority", () => ({
    ACTaskPriority: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskSelector", () => ({
    StatusChip: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTaskStatus", () => ({
    ACTaskStatus: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTeamProjects", () => ({
    ACTeamProjects: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/ACTeamUsers", () => ({
    ACTeamUsers: () => null,
}));
vi.mock("../features/tasks/components/autocompletes/MultiMemberPicker", () => ({
    MultiMemberPicker: () => null,
}));
vi.mock("../features/tasks/components/modals/ModalManageTags", () => ({
    ModalManageTags: () => null,
}));
vi.mock("../features/tasks/components/contents/base/CustomFieldsBlock", () => ({
    CustomFieldsBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/DynamicURLManager", () => ({
    DynamicURLManager: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskDueDateInput", () => ({
    TaskDueDateInput: () => null,
}));
vi.mock("../features/tasks/components/contents/base/sub/TaskStartDateInput", () => ({
    TaskStartDateInput: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskDeliveriesBlock", () => ({
    TaskDeliveriesBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskDependenciesBlock", () => ({
    isCurrentlyBlocked: () => false,
    TaskDependenciesBlock: () => null,
}));

vi.mock("../features/tasks/services/loadSpecificTask", () => ({
    loadSpecificTask: vi.fn(() => new Promise(() => undefined)),
}));

// ------------------------------------------------------------------ host --

const PROJECT = { projectId: 7, projectName: "Proj" };
const ME = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" };

const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

const makeTask = (id: number, text: string): TaskProps =>
    ({
        id,
        displayId: `PRJ-${id}`,
        title: `Task ${id}`,
        body: doc(text),
        attachments: [],
        links: [],
        tags: [],
        collaborators: [],
        project: PROJECT,
        status: { code: 0, status: "Open", color: "#0044c2", textColor: "white" },
        priority: { priority: "Medium" },
        effortLevel: { level: "Medium" },
        assignee: ME,
        reporter: ME,
        parentTaskId: null,
        rootTaskId: id,
        isMilestone: false,
        updatedAt: "2026-11-01 10:00:00",
    }) as unknown as TaskProps;

const makeMilestone = (milestoneId: number) => ({
    milestoneId,
    taskId: milestoneId * 100,
    displayId: `PRJ-${milestoneId}`,
    projectId: PROJECT.projectId,
    teamId: "t1",
    sprintId: null,
    folderId: null,
    reporterId: null,
    reporter: null,
    title: `Milestone ${milestoneId}`,
    description: doc(`milestone ${milestoneId}`),
    status: "Open",
    statusCode: null,
    priority: null,
    priorityCode: null,
    startDate: null,
    dueDate: null,
    tags: [],
    links: [],
    customFieldValues: {},
    collaborators: [],
    assignees: [],
    isDeleted: false,
    tsCreatedAt: "2026-11-01 10:00:00",
    tsUpdatedAt: "2026-11-01 10:00:00",
    tasksTotal: 0,
    tasksClosed: 0,
});

const host: {
    open: (task: TaskProps) => void;
    /** The chat pane: another task is asked for, its data not here yet. */
    request: (id: number) => void;
    /** The milestone preview takes over the pane. */
    showMilestone: () => void;
    openMilestone: (id: number) => void;
    renew: () => void;
    reloadList: () => void;
} = {
    open: () => undefined,
    request: () => undefined,
    showMilestone: () => undefined,
    openMilestone: () => undefined,
    renew: () => undefined,
    reloadList: () => undefined,
};
let renewed = 0;

/** The milestone list as the server sends it since MIP-3076 (`lean`): no description. Each
 *  read of one milestone waits for the test to answer it. */
const server = {
    lean: false,
    reads: [] as { id: number; ok: (description?: unknown) => void; fail: () => void }[],
};
type Row = Omit<ReturnType<typeof makeMilestone>, "description"> & { description?: unknown };
const listRow = (milestoneId: number, tsUpdatedAt?: string): Row => {
    const row: Row = makeMilestone(milestoneId);
    if (server.lean) delete row.description;
    return tsUpdatedAt ? { ...row, tsUpdatedAt } : row;
};

const patches: {
    milestoneId: number;
    text: string;
    meta: unknown;
    ok: () => void;
    fail: (retry?: boolean) => void;
}[] = [];
const updateExistingMilestone = (
    input: MilestoneInput,
    _p: number,
    _s: unknown,
    meta: unknown,
    opts?: MilestoneOpts
) =>
    new Promise((resolve) => {
        patches.push({
            milestoneId: input.milestoneId,
            text: input.description[0].text,
            meta,
            ok: () => resolve(makeMilestone(input.milestoneId)),
            fail: (retry = true) => {
                opts?.refusal?.onNotSaved?.(retry);
                resolve(null);
            },
        });
    });

const Host = ({ milestone, chat }: { milestone: boolean; chat: boolean }) => {
    const [requested, setRequested] = useState<number | null>(null);
    const [asMilestone, setAsMilestone] = useState(false);
    host.showMilestone = () => setAsMilestone(true);
    host.request = setRequested;
    const [task, setTask] = useState<TaskProps | undefined>(
        milestone ? undefined : makeTask(1, "loaded")
    );
    const [milestoneId, setMilestoneId] = useState(1);
    const [token, setToken] = useState(0);
    const [rows, setRows] = useState(() => [listRow(1), listRow(2)]);
    host.reloadList = () => {
        setRows([1, 2].map((id) => listRow(id, "2026-11-02 10:00:00")));
    };
    const refreshMilestone = (id: number) => {
        if (!server.lean) return Promise.resolve(null);
        return new Promise((resolve) => {
            server.reads.push({
                id,
                ok: (description = doc(`milestone ${id}`)) => {
                    const full = { ...makeMilestone(id), description };
                    setRows((all) => all.map((m) => (m.milestoneId === id ? full : m)));
                    resolve(full);
                },
                fail: () => resolve(null),
            });
        });
    };
    host.open = setTask;
    host.renew = () => setToken(1);
    host.openMilestone = setMilestoneId;
    const useTM = stubBag({
        currentPreviewTask: task,
        currentPreviewTaskId: requested ?? (task ? Number(task.id) : -1),
        setCurrentPreviewTask: setTask,
        currentPreviewKind: milestone || asMilestone ? "milestone" : "task",
        currentPreviewMilestoneId: milestone || asMilestone ? milestoneId : -1,
        previewLoadFailedTaskId: null,
        allTasks: [],
        setIsTaskPreviewVisible: (visible: boolean) => {
            if (!visible) header.hidden += 1;
        },
        taskComments: [],
        taskCommentLines: 1,
        taskDependencies: {},
        loadTaskDependenciesFor: () => new Promise(() => undefined),
    });
    const useSM = stubBag({
        projectMilestones: { [PROJECT.projectId]: rows },
        refreshMilestone,
        convertedMilestones: {},
        projectSprints: {},
        updateExistingMilestone: (...args: Parameters<typeof updateExistingMilestone>) => {
            renewed += token;
            return updateExistingMilestone(...args);
        },
        isMilestoneFavorited: () => false,
    });
    return (
        <TaskPreview
            guardStaleTaskId={chat}
            myself={ME as never}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({}) as never}
            useNM={stubBag({ taskNoteMeta: undefined }) as never}
            usePM={stubBag({ teamProjects: [] }) as never}
            useSM={useSM as never}
            useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: [] }) as never}
            useTM={useTM as never}
            useUISM={stubBag({}) as never}
        />
    );
};

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const mount = async ({ milestone = false, chat = false } = {}) => {
    const view = render(
        <CssVarsProvider>
            <Host chat={chat} milestone={milestone} />
        </CssVarsProvider>
    );
    await pass(200); // the baseline of the loaded body is taken
    return view;
};
/** A keystroke: marked edited at once, the text still in the editor's debounce. */
const type = (text: string) =>
    act(async () => {
        editor.text = text;
        editor.pending = true;
        (editor.props as BodyProps).setTaskBodyEdited(true);
        (editor.props as BodyProps).setTaskBodySaved(false);
    });
/** The debounce fires. */
const pause = () => act(async () => sync());
const answer = (call: () => void) => act(async () => call());
const sent = () => net.puts.map((p) => [p.id, p.text]);
const patched = () => patches.map((p) => [p.milestoneId, p.text]);

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    repairs.length = 0;
    resumeKeepingUnsavedBodies();
    forgetTaskBodySaves();
    vi.mocked(loadSpecificTask).mockReset();
    vi.mocked(loadSpecificTask).mockImplementation(() => new Promise(() => undefined));
    net.puts.length = 0;
    patches.length = 0;
    server.lean = false;
    server.reads.length = 0;
    renewed = 0;
    header.hidden = 0;
    editor.pending = false;
    editor.props = null;
});
afterEach(() => {
    vi.useRealTimers();
});

describe("task body autosave", () => {
    const firstSaveInFlight = async () => {
        const view = await mount();
        await type("but it must ");
        await pause();
        await pass(3000);
        expect(sent()).toEqual([[1, "but it must "]]);
        return view;
    };

    it("sends the words typed while the save was in flight", async () => {
        await firstSaveInFlight();
        await type("but it must be visually improved.");
        await pause();
        await answer(net.puts[0].ok);
        await pass(3000);
        expect(sent()[1]).toEqual([1, "but it must be visually improved."]);
    });

    it("sends words that were still in the editor's debounce when the save finished", async () => {
        await firstSaveInFlight();
        await type("but it must be visually improved.");
        await answer(net.puts[0].ok);
        await pass(3000);
        expect(sent()[1]).toEqual([1, "but it must be visually improved."]);
    });

    it("goes quiet once everything typed is stored", async () => {
        await firstSaveInFlight();
        await answer(net.puts[0].ok);
        await pass(12000);
        expect(net.puts).toHaveLength(1);
    });

    it("saves a change that goes back to what was first loaded", async () => {
        await firstSaveInFlight();
        await answer(net.puts[0].ok);
        await type("loaded");
        await pause();
        await pass(3000);
        expect(sent()[1]).toEqual([1, "loaded"]);
    });

    it("sends a failed save again without another keystroke", async () => {
        await firstSaveInFlight();
        await answer(() => net.puts[0].fail(true));
        await pass(3000);
        expect(sent()[1]).toEqual([1, "but it must "]);
    });

    it("waits longer between one failed retry and the next", async () => {
        await firstSaveInFlight();
        for (let i = 0; i < 6; i++) {
            await answer(() => net.puts[net.puts.length - 1].fail(true));
            await pass(3000);
        }
        // 3 s ticks: first retry at once, then after 6, 12 s: not one per tick.
        expect(net.puts.length).toBeLessThan(5);
    });

    it("does not repeat a save the server will never take", async () => {
        await firstSaveInFlight();
        await answer(() => net.puts[0].fail(false));
        await pass(12000);
        expect(net.puts).toHaveLength(1);
    });

    it("saves the last words when the preview closes", async () => {
        const view = await mount();
        await type("typed just before leaving");
        view.unmount();
        expect(sent()).toEqual([[1, "typed just before leaving"]]);
    });

    it("saves the last words of the outgoing task on a switch", async () => {
        await mount();
        await type("typed just before switching");
        await act(async () => host.open(makeTask(2, "other")));
        expect(sent()).toEqual([[1, "typed just before switching"]]);
    });

    it("does not let a reload of the same task replace unsaved words", async () => {
        await mount();
        await type("not saved yet");
        await pause();
        await act(async () => host.open(makeTask(1, "loaded")));
        await pass(3000);
        expect(sent()).toEqual([[1, "not saved yet"]]);
    });
});

// MIP-3899: the save made while leaving a task follows one already on its way.
describe("leaving a task while its description is being saved", () => {
    const leavingWords = async () => {
        const view = await mount();
        await type("first");
        await pause();
        await pass(3000);
        await pass(10); // the words that follow are later than the save
        await type("first and second");
        return view;
    };
    const kept = () => localStorage.getItem(`${UNSAVED_TASK_BODY_PREFIX}${ME.userId}.1`);

    it("sends the last words only after that save, on closing", async () => {
        const view = await leavingWords();
        view.unmount();
        await pass(10);
        expect(sent()).toEqual([[1, "first"]]);
        expect(kept()).toContain("first and second");
        await answer(net.puts[0].ok);
        expect(sent()).toEqual([
            [1, "first"],
            [1, "first and second"],
        ]);
        expect(kept()).toContain("first and second");
        await answer(net.puts[1].ok);
        expect(kept()).toBeNull();
    });

    it("closes at once from the header, and still sends them only after that save", async () => {
        const view = await leavingWords();
        await answer(() => header.close());
        expect(header.hidden).toBe(1);
        expect(sent()).toEqual([[1, "first"]]);
        view.unmount();
        await answer(net.puts[0].ok);
        await answer(net.puts[1].ok);
        await pass(10);
        expect(sent()).toEqual([
            [1, "first"],
            [1, "first and second"],
        ]);
        expect(kept()).toBeNull();
    });

    it("closes from the header after its own save when none is on its way", async () => {
        await mount();
        await type("typed just before closing");
        await answer(() => header.close());
        expect(header.hidden).toBe(0);
        await answer(net.puts[0].ok);
        expect(header.hidden).toBe(1);
    });

    it("sends them only after that save, on opening another task", async () => {
        await leavingWords();
        await answer(() => host.open(makeTask(2, "other")));
        await pass(200);
        expect(sent()).toEqual([[1, "first"]]);
        await answer(net.puts[0].ok);
        expect(sent()[1]).toEqual([1, "first and second"]);
    });

    it("sends them after that save failed", async () => {
        const view = await leavingWords();
        view.unmount();
        await answer(() => net.puts[0].fail(true));
        expect(sent()[1]).toEqual([1, "first and second"]);
    });

    it("stops waiting for a save that never answers", async () => {
        const view = await leavingWords();
        view.unmount();
        await pass(29_000);
        expect(sent()).toEqual([[1, "first"]]);
        await pass(2_000);
        expect(sent()[1]).toEqual([1, "first and second"]);
    });

    it("does not upload again a file that save was carrying", async () => {
        const view = await mount();
        await type("words");
        await pause();
        await answer(() =>
            host.open({
                ...makeTask(1, "loaded"),
                attachments: [{ attachment_id: -1, file: new File(["x"], "a.txt") }],
            } as unknown as TaskProps)
        );
        await pass(10);
        expect(net.puts.map((p) => p.files)).toEqual([[-1]]);
        await type("words beside the file");
        view.unmount();
        await answer(net.puts[0].ok);
        expect(net.puts[1].text).toBe("words beside the file");
        expect(net.puts[1].files).toEqual([]);
    });
});

describe("milestone description autosave", () => {
    const firstPatchInFlight = async () => {
        const view = await mount({ milestone: true });
        await type("but it must ");
        await pause();
        await pass(3000);
        expect(patched()).toEqual([[1, "but it must "]]);
        return view;
    };

    it("sends the words typed while the save was in flight", async () => {
        await firstPatchInFlight();
        await type("but it must be visually improved.");
        await answer(patches[0].ok);
        await pass(3000);
        expect(patched()[1]).toEqual([1, "but it must be visually improved."]);
    });

    it("sends a failed save again without another keystroke", async () => {
        await firstPatchInFlight();
        await answer(() => patches[0].fail());
        await pass(3000);
        expect(patched()[1]).toEqual([1, "but it must "]);
    });

    it("retries with the save function of now, not the one the timer started with", async () => {
        await firstPatchInFlight();
        await answer(() => patches[0].fail());
        // The token was renewed: the app hands the preview a new save function.
        await act(async () => host.renew());
        await pass(3000);
        expect(renewed).toBe(1);
    });

    it("saves into its own milestone on a switch, never into the next one", async () => {
        await mount({ milestone: true });
        await type("typed just before switching");
        await act(async () => host.openMilestone(2));
        await pass(6000);
        expect(patched()).toEqual([[1, "typed just before switching"]]);
    });
});

describe("a description the list did not send (MIP-3076)", () => {
    const open = async () => {
        server.lean = true;
        return mount({ milestone: true });
    };
    const opened = () => (editor.props as BodyProps | null)?.body?.[0]?.text ?? null;

    it("opens no editor and saves nothing while it is on its way", async () => {
        const view = await open();
        await pass(30000);
        expect(editor.props).toBeNull();
        expect(view.getByText("Loading description…")).toBeTruthy();
        expect(patches).toHaveLength(0);
        view.unmount();
        expect(patches).toHaveLength(0);
    });

    it("opens the editor on the description once it is here", async () => {
        const view = await open();
        await answer(() => server.reads[0].ok());
        expect(opened()).toBe("milestone 1");
        expect(view.queryByText("Loading description…")).toBeNull();
        await pass(12000);
        expect(patches).toHaveLength(0);
    });

    it("opens an empty editor only for a milestone that has none", async () => {
        await open();
        await answer(() => server.reads[0].ok(null));
        expect((editor.props as BodyProps).body).toEqual([]);
        await pass(12000);
        expect(patches).toHaveLength(0);
    });

    it("says a failed load and offers a retry, with no editor to type into", async () => {
        const view = await open();
        await answer(server.reads[0].fail);
        await pass(30000);
        expect(editor.props).toBeNull();
        expect(view.getByText("Couldn't load the description")).toBeTruthy();
        expect(patches).toHaveLength(0);

        await act(async () => view.getByRole("button", { name: /retry/i }).click());
        expect(view.getByText("Loading description…")).toBeTruthy();
        await answer(() => server.reads[1].ok());
        expect(opened()).toBe("milestone 1");
        await type("and a line");
        await pause();
        await pass(3000);
        expect(patched()).toEqual([[1, "and a line"]]);
    });

    it("keeps the editor and its words when the list is read again without it", async () => {
        await open();
        await answer(() => server.reads[0].ok());
        await type("typed before the list came back");
        await pause();
        await act(async () => host.reloadList());
        expect(opened()).toBe("milestone 1");
        await pass(3000);
        expect(patched()).toEqual([[1, "typed before the list came back"]]);
    });

    it("saves nothing into a milestone left before its description arrived", async () => {
        await open();
        await act(async () => host.openMilestone(2));
        await answer(() => server.reads[0].ok());
        await pass(12000);
        expect(editor.props).toBeNull();
        await answer(() => server.reads[1].ok());
        expect(opened()).toBe("milestone 2");
        expect(patches).toHaveLength(0);
    });
});

/** The stub editor's documents, as the helpers type them. */
const blocks = (text: string) => doc(text) as unknown as PartialBlock[];

describe("words that may not have been saved (MIP-2455)", () => {
    const kept = () =>
        Object.keys(localStorage).filter((key) => key.startsWith(UNSAVED_TASK_BODY_PREFIX));
    /** What the server answers when the repair asks for the task. */
    const serverHas = (text: string) =>
        vi.mocked(loadSpecificTask).mockImplementation(async () => [makeTask(1, text)]);

    const reload = async () => {
        const view = await mount();
        await type("typed before the reload");
        await act(async () => void window.dispatchEvent(new Event("pagehide")));
        expect(kept()).toHaveLength(1);
        // The page is gone: nothing it had on the way arrives.
        const record = localStorage.getItem(kept()[0])!;
        const key = kept()[0];
        view.unmount();
        localStorage.setItem(key, record);
        net.puts.length = 0;
        forgetTaskBodySaves();
    };

    it("are saved when the task is opened after a reload", async () => {
        await reload();
        serverHas("loaded");
        await mount();
        expect(repairs.map((r) => [r.id, r.text])).toEqual([[1, "typed before the reload"]]);
        // The body alone (`base_project` says the project is not being changed, MIP-2524):
        // nothing a person changes meanwhile can be put back by it.
        expect(repairs[0].sent).toEqual(["base_project", "content", "project", "task_id", "team"]);
        await answer(repairs[0].ok);
        expect(kept()).toHaveLength(0);
        expect(net.puts).toHaveLength(0);
    });

    it("never overwrite what someone wrote since", async () => {
        await reload();
        serverHas("written through the API meanwhile");
        await mount();
        await pass(6000);
        expect(repairs).toHaveLength(0);
        expect(net.puts).toHaveLength(0);
        expect(kept()).toHaveLength(0);
    });

    it("are kept while the server cannot be asked", async () => {
        await reload();
        vi.mocked(loadSpecificTask).mockImplementation(async () => []);
        await mount();
        expect(repairs).toHaveLength(0);
        expect(kept()).toHaveLength(1);
    });

    it("are saved on the next visit when the save made while switching failed", async () => {
        await mount();
        await type("typed just before switching");
        await act(async () => host.open(makeTask(2, "other")));
        await answer(() => net.puts[0].fail(true));
        expect(kept()).toHaveLength(1);

        serverHas("loaded");
        await act(async () => host.open(makeTask(1, "loaded")));
        await pass(200);
        expect(repairs.map((r) => [r.id, r.text])).toEqual([[1, "typed just before switching"]]);
        await answer(repairs[0].ok);
        expect(kept()).toHaveLength(0);
    });

    it("are forgotten once the save made while leaving has stored them", async () => {
        const view = await mount();
        await type("typed just before leaving");
        view.unmount();
        expect(kept()).toHaveLength(1);
        await answer(net.puts[0].ok);
        expect(kept()).toHaveLength(0);
    });

    it("do not survive a later save, which has something newer", () => {
        keepUnsavedBody("u1", 1, blocks("older"), "base");
        settleUnsavedBody("u1", 1, blocks("newer"), { stored: true, startedAt: Date.now() + 1 });
        expect(kept()).toHaveLength(0);
    });

    it("stay, on top of it, when an earlier save lands after they were kept", () => {
        keepUnsavedBody("u1", 1, blocks("older and more"), "base");
        settleUnsavedBody("u1", 1, blocks("older"), {
            stored: true,
            startedAt: Date.now() - 1000,
        });
        expect(JSON.parse(localStorage.getItem(kept()[0])!).bases[0]).toContain("older");
    });

    it("stay when a later save only restates the stored body", () => {
        keepUnsavedBody(
            "u1",
            1,
            blocks("typed"),
            JSON.stringify([{ text: "old", type: "paragraph" }])
        );
        settleUnsavedBody("u1", 1, blocks("old"), { stored: true, startedAt: Date.now() + 1 });
        expect(kept()).toHaveLength(1);
    });

    it("are saved when a save that was still in flight did arrive", async () => {
        const end = trackTaskBodySave(1, blocks("half"));
        keepUnsavedBody("u1", 1, blocks("half and the rest"), "[]");
        end();
        serverHas("half");
        await mount();
        expect(repairs.map((r) => r.text)).toEqual(["half and the rest"]);
        await answer(repairs[0].ok);
    });

    it("give way to what is typed while the server is being asked", async () => {
        await reload();
        let arrive = (_: TaskProps[]) => {};
        vi.mocked(loadSpecificTask).mockImplementation(
            () => new Promise((resolve) => (arrive = resolve))
        );
        await mount();
        await type("typed while loading");
        await answer(() => arrive([makeTask(1, "loaded")]));
        expect(repairs).toHaveLength(0);
    });

    it("go before a save made while they are on the way", async () => {
        await reload();
        serverHas("loaded");
        await mount();
        await type("newer words");
        await pause();
        await pass(3000);
        expect(net.puts).toHaveLength(0);
        await answer(repairs[0].ok);
        expect(sent()).toEqual([[1, "newer words"]]);
    });

    it("never hand the next task's body to a save that waited for them", async () => {
        await reload();
        serverHas("loaded");
        await mount();
        await type("newer words");
        await act(async () => host.open(makeTask(2, "other task's body")));
        expect(net.puts).toHaveLength(0);
        await answer(repairs[0].ok);
        expect(sent()).toEqual([[1, "newer words"]]);
    });

    it("stay when the save that carried them was refused", () => {
        keepUnsavedBody("u1", 1, blocks("typed"), "[]");
        settleUnsavedBody("u1", 1, blocks("typed"), { stored: false, startedAt: Date.now() + 1 });
        expect(kept()).toHaveLength(1);
    });

    it("go when the person typed them away again, even back to the old text", () => {
        keepUnsavedBody(
            "u1",
            1,
            blocks("typed"),
            JSON.stringify([{ text: "old", type: "paragraph" }])
        );
        settleUnsavedBody("u1", 1, blocks("old"), {
            stored: true,
            startedAt: Date.now() + 1,
            typed: true,
        });
        expect(kept()).toHaveLength(0);
    });

    it("count the repair on its way for words kept meanwhile", async () => {
        await reload();
        serverHas("loaded");
        await mount();
        await type("newer words");
        await act(async () => void window.dispatchEvent(new Event("pagehide")));
        expect(JSON.parse(localStorage.getItem(kept()[0])!).bases.join()).toContain(
            "typed before the reload"
        );
        await answer(repairs[0].ok);
    });

    it("are sent once for two previews of the same task", async () => {
        await reload();
        serverHas("loaded");
        await mount();
        await mount();
        expect(repairs).toHaveLength(1);
        await answer(repairs[0].ok);
    });

    it("include what was typed when the milestone preview takes the pane", async () => {
        await mount();
        await type("typed just before the milestone");
        await act(async () => host.showMilestone());
        await act(async () => host.open(makeTask(2, "other")));
        await pass(3000);
        const record = kept().map((key) => localStorage.getItem(key)!);
        expect([...record, ...net.puts.map((p) => p.text)].join()).toContain(
            "typed just before the milestone"
        );
    });

    it("go with the sign-out", () => {
        keepUnsavedBody("u1", 1, blocks("private"), "base");
        clearSignOutLocalStorage();
        expect(kept()).toHaveLength(0);
        // The preview unmounts after the sweep: nothing may be written back.
        keepUnsavedBody("u1", 1, blocks("private"), "base");
        expect(kept()).toHaveLength(0);
    });

    it("reach the save when the chat pane swaps the editor for its loader", async () => {
        await mount({ chat: true });
        await type("typed just before the loader");
        await act(async () => host.request(2));
        await act(async () => host.open(makeTask(2, "other")));
        expect(sent()).toEqual([[1, "typed just before the loader"]]);
    });
});

// -------------------------------------------------- the page goes (MIP-3840) --

const leavingFetch = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(new Response()));
/** What went out with a request made to outlive the page. */
const outlived = () =>
    leavingFetch.mock.calls.map(([url, init]) => ({
        path: new URL(url, "http://x").pathname.replace(/^.*(?=\/(task|milestone)\/)/, ""),
        method: init.method,
        keepalive: init.keepalive,
        body: JSON.parse(String(init.body)) as Record<string, unknown>,
    }));
const pageHide = () => act(async () => void window.dispatchEvent(new Event("pagehide")));
const hide = async () => {
    Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
    });
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
};
const inThePhoneApp = () => {
    window.ReactNativeWebView = { postMessage: () => undefined };
    sessionStorage.setItem("genos-web-part", "screen");
};

describe("words typed just before the page goes (MIP-3840)", () => {
    beforeEach(() => {
        leavingFetch.mockClear();
        vi.stubGlobal("fetch", leavingFetch);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        delete (document as { visibilityState?: string }).visibilityState;
        delete window.ReactNativeWebView;
        sessionStorage.clear();
    });

    it("sends a task's words with a request that outlives a closing page", async () => {
        await mount();
        await type("typed just before closing the tab");
        await pageHide();
        expect(outlived()).toEqual([
            {
                path: "/task/",
                method: "PUT",
                keepalive: true,
                body: {
                    task_id: 1,
                    team: "t1",
                    project: 7,
                    base_project: 7,
                    content: doc("typed just before closing the tab"),
                },
            },
        ]);
    });

    it("sends nothing when nothing was typed", async () => {
        await mount();
        await pageHide();
        await hide();
        expect(leavingFetch).not.toHaveBeenCalled();
        expect(net.puts).toHaveLength(0);
    });

    it("saves a task at once when the page is hidden", async () => {
        await mount();
        await type("typed just before switching apps");
        await hide();
        expect(sent()).toEqual([[1, "typed just before switching apps"]]);
    });

    it("saves a task in the phone app as soon as the editor's pause ends", async () => {
        inThePhoneApp();
        await mount();
        await type("typed in the app");
        await pause();
        await pass(10);
        expect(sent()).toEqual([[1, "typed in the app"]]);
    });

    it("waits for the interval in a browser, as before", async () => {
        await mount();
        await type("typed in a browser");
        await pause();
        await pass(10);
        expect(net.puts).toHaveLength(0);
    });

    it("never puts a second save over one on its way, then sends the newer words", async () => {
        inThePhoneApp();
        await mount();
        await type("first");
        await pause();
        await pass(10);
        await type("first and second");
        await pause();
        await pass(6000); // the interval neither
        expect(sent()).toEqual([[1, "first"]]);
        await answer(net.puts[0].ok);
        await pass(10);
        expect(sent()[1]).toEqual([1, "first and second"]);
    });

    it("sends a milestone's words with a request that outlives a closing page", async () => {
        await mount({ milestone: true });
        await type("milestone words, tab closed");
        await pageHide();
        expect(outlived()).toEqual([
            {
                path: "/milestone/1/",
                method: "PATCH",
                keepalive: true,
                body: { description: doc("milestone words, tab closed") },
            },
        ]);
    });

    it("saves a milestone at once when the page is hidden", async () => {
        await mount({ milestone: true });
        await type("milestone words, app switched");
        await hide();
        expect(patched()).toEqual([[1, "milestone words, app switched"]]);
    });

    it("saves a milestone in the phone app as soon as the editor's pause ends", async () => {
        inThePhoneApp();
        await mount({ milestone: true });
        await type("typed in the app");
        await pause();
        await pass(10);
        expect(patched()).toEqual([[1, "typed in the app"]]);
    });

    const closedWithMilestoneWords = async () => {
        const view = await mount({ milestone: true });
        await type("milestone words, no network");
        await pageHide();
        const key = Object.keys(localStorage).find((k) => k.endsWith("milestone-1"))!;
        const record = localStorage.getItem(key)!;
        view.unmount();
        localStorage.setItem(key, record);
        patches.length = 0;
        server.lean = true;
        return key;
    };

    it("sends a milestone's kept words when it is opened again", async () => {
        const key = await closedWithMilestoneWords();
        await mount({ milestone: true });
        await answer(() => server.reads[0].ok());
        expect(patched()).toEqual([[1, "milestone words, no network"]]);
        await answer(patches[0].ok);
        expect(localStorage.getItem(key)).toBeNull();
    });

    it("never puts kept milestone words over what someone wrote since", async () => {
        const key = await closedWithMilestoneWords();
        await mount({ milestone: true });
        await answer(() => server.reads[0].ok(doc("written by someone else")));
        await pass(6000);
        expect(patches).toHaveLength(0);
        expect(localStorage.getItem(key)).toBeNull();
    });

    const keptKeys = () => Object.keys(localStorage).filter((k) => /unsaved\w+Body/.test(k));
    const mention = { type: "mention", props: { userId: "u2", userName: "Alice" } };

    it("keeps the words first when the page is hidden with a save still on its way", async () => {
        await mount();
        await type("first");
        await pause();
        await pass(3000);
        await type("first and second");
        await hide();
        expect(sent()).toEqual([[1, "first"]]);
        expect(localStorage.getItem(keptKeys()[0])).toContain("first and second");
    });

    it("keeps a milestone's words first when the page is hidden", async () => {
        await mount({ milestone: true });
        await type("milestone words, app switched");
        await hide();
        expect(localStorage.getItem(keptKeys()[0])).toContain("milestone words");
    });

    it("leaves a new mention to the kept copy, whose save tells the person", async () => {
        await mount();
        await act(async () => {
            (editor.props as BodyProps).setTaskBodyEdited(true);
            (editor.props as BodyProps).setBody([{ type: "paragraph", content: [mention] }]);
        });
        await pageHide();
        expect(leavingFetch).not.toHaveBeenCalled();
        expect(keptKeys()).toHaveLength(1);
    });

    it("says nothing twice: a closing page turns hidden after pagehide", async () => {
        await mount();
        await type("closing");
        await pageHide();
        await hide();
        expect(leavingFetch).toHaveBeenCalledTimes(1);
        expect(net.puts).toHaveLength(0);
    });

    it("tells who was mentioned when it sends a milestone's kept words", async () => {
        await closedWithMilestoneWords();
        await mount({ milestone: true });
        await answer(() => server.reads[0].ok());
        expect(patches[0].meta).toMatchObject({ taskId: 100, projectId: 7 });
    });

    it("stops sending kept milestone words the server refuses for good", async () => {
        const key = await closedWithMilestoneWords();
        await mount({ milestone: true });
        await answer(() => server.reads[0].ok());
        await answer(() => patches[0].fail(false));
        expect(localStorage.getItem(key)).toBeNull();
    });

    it("saves a milestone's last words after the save on its way, never over it", async () => {
        const view = await mount({ milestone: true });
        await type("first");
        await pause();
        await pass(3000);
        await type("first and second");
        view.unmount();
        expect(patched()).toEqual([[1, "first"]]);
        await answer(patches[0].ok);
        expect(patched()[1]).toEqual([1, "first and second"]);
    });
});
