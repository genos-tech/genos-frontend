/**
 * MIP-3000: a task opened before is drawn from this device with all its side blocks, before any
 * of its loads answers; the answers then replace what was drawn, and a failed one does not.
 *
 * The REAL `TaskPreview` over the real cache modules (fake IndexedDB), harness as in
 * `TaskPreviewInitialTab.test.tsx`.
 */
import "fake-indexeddb/auto";

import { act, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { render, screen } from "@testing-library/react";
import { deleteDB } from "idb";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DB_NAME } from "../db/config";
import { taskViewWriter } from "../db/services/task-view.service";
import { TaskPreview } from "../features/tasks/components/contents/TaskPreview";
import { cachedDraw } from "../features/tasks/services/cachedDrawSlot";
import { cachedTaskViewOf, DRAWN_PARTS_MS } from "../features/tasks/services/cachedTaskDraw";
import { loadTaskDependenciesInto } from "../features/tasks/services/loadTaskDependencies";
import type { TaskProps } from "../types/tasks";

// ---------------------------------------------------------------- network --

type Pending = { url: string; resolve: (data: unknown) => void; reject: (e: unknown) => void };
const network = vi.hoisted(() => ({
    all: [] as { url: string }[],
    pending: [] as Pending[],
}));

vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({
        get: (url: string) =>
            new Promise((resolve, reject) => {
                network.all.push({ url });
                network.pending.push({
                    url,
                    resolve: (data) => resolve({ data }),
                    reject,
                });
            }),
    }),
}));

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "test-token" }),
}));

// Reads of the IndexedDB task cache: always a miss, so the parent task goes to
// the network and shows up in the request list.
const device = vi.hoisted(() => new Map<number, unknown>());
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: vi.fn(async (id: number) => device.get(id) ?? null),
    cacheFullTask: vi.fn(async () => undefined),
    invalidateCachedFullTask: vi.fn(async () => undefined),
}));

// GitHub lookups belong to MIP-967: they resolve at once and change nothing.
vi.mock("../features/integrations/services/github", () => ({
    tryLoadLinkedBranches: vi.fn(async () => null),
    tryLoadLinkedPulls: vi.fn(async () => null),
}));
vi.mock("../features/integrations/services/prStatusCache", () => ({
    getCachedOrFetchPrStatus: vi.fn(async () => null),
}));

// -------------------------------------------------------- stubbed leaves --

// What the tab body was handed, one entry per render (a recorder, so a test
// can also assert what was NEVER shown).
const stubs = vi.hoisted(() => ({ seen: [] as string[] }));

vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskBodyBlock", () => ({
    TaskBodyBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCustomBarBlock", () => ({
    TaskCustomBarBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskTabBlock", () => ({
    // Shows what reached the tab body, so a test can see what landed.
    TaskTabBlock: (p: Record<string, unknown>) => {
        stubs.seen.push(
            `c${(p.taskComments as unknown[]).length}a${(p.taskActivities as unknown[]).length}n${(p.taskNotes as unknown[]).length}`
        );
        return (
            <div
                data-activities={(p.taskActivities as unknown[]).length}
                data-comments={(p.taskComments as unknown[]).length}
                data-notes={(p.taskNotes as unknown[]).length}
                data-tab={String(p.tabIndex)}
                data-testid="tabs"
            />
        );
    },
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
    // The deliveries the block was handed, so a test can see what landed.
    TaskDeliveriesBlock: (p: { deliveries?: unknown[] }) => (
        <div data-count={p.deliveries?.length ?? 0} data-testid="deliveries" />
    ),
}));
vi.mock("../features/tasks/components/contents/base/TaskDependenciesBlock", () => ({
    isCurrentlyBlocked: () => false,
    TaskDependenciesBlock: () => null,
}));

// ------------------------------------------------------------------ data --

const PROJECT = { projectId: 7, projectName: "Proj" };
const ME = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" };

// Every test uses its own family of ids: the request caches live at module
// level and would answer a second test's first open without a request.
// Within a family: the first task is a subtask, the second a subtask of
// another parent, the third has no parent.
const family = (n: number) => [n * 10 + 1, n * 10 + 2, n * 10 + 3] as const;
const role = (id: number) => id % 10;
const parentOf = (id: number): number | null =>
    role(id) === 1 ? id + 4 : role(id) === 2 ? id + 4 : null;

const makeTask = (id: number, over: Partial<TaskProps> = {}): TaskProps =>
    ({
        id,
        displayId: `PRJ-${id}`,
        title: `Task ${id}`,
        body: [],
        attachments: [],
        links: [],
        tags: [],
        collaborators: [],
        project: PROJECT,
        status: { code: 0, status: "Open", color: "#0044c2", textColor: "white" },
        assignee: ME,
        reporter: ME,
        parentTaskId: parentOf(id),
        rootTaskId: id,
        isMilestone: false,
        updatedAt: "2026-11-01 10:00:00",
        ...over,
    }) as unknown as TaskProps;

type Key =
    | "comments"
    | "activity"
    | "notes"
    | "dependencies"
    | "children"
    | "deliveries"
    | "parent";

const ROUTE: Record<Key, RegExp> = {
    comments: /^\/task\/comment\//,
    activity: /^\/task\/activity\//,
    notes: /^\/note\/task\//,
    dependencies: /^\/task\/dependency\/list\//,
    children: /^\/task\/childTasks\//,
    deliveries: /^\/task\/deliveries\//,
    parent: /^\/task\/getTask\//,
};

// What each endpoint answers, per task, so a test can tell WHOSE data landed:
// every role gets different sizes (and titles).
const SIZE: Record<number, Record<Exclude<Key, "children" | "parent">, number>> = {
    1: { comments: 3, activity: 2, notes: 1, dependencies: 1, deliveries: 1 },
    2: { comments: 0, activity: 4, notes: 2, dependencies: 2, deliveries: 3 },
    3: { comments: 2, activity: 1, notes: 3, dependencies: 3, deliveries: 2 },
};
const rows = (n: number, make: (i: number) => unknown) =>
    Array.from({ length: n }, (_, i) => make(i));

/** `taskId` is the id in the request: the task itself, or the parent's id for `parent`. */
const payload = (key: Key, taskId: number): unknown => {
    switch (key) {
        case "children":
            return rows(role(taskId), (i) =>
                makeTask(taskId * 100 + i, { title: `child ${taskId}.${i}` })
            );
        case "parent":
            return [makeTask(taskId, { title: `parent ${taskId}`, parentTaskId: null })];
        case "dependencies":
            return { blocking: rows(SIZE[role(taskId)][key], (i) => ({ id: i })), blockedBy: [] };
        default:
            return rows(SIZE[role(taskId)][key], (i) => ({ id: i, commentId: i, taskId }));
    }
};

const taskIdOfUrl = (url: string): number => {
    const q = new URLSearchParams(url.split("?")[1] ?? "");
    return Number(q.get("current_task_id") ?? q.get("task_id"));
};

/** The request that `key` made for task `forTask` (the parent request names the parent's id). */
const pendingFor = (key: Key, forTask: number) =>
    network.pending.find(
        (p) =>
            ROUTE[key].test(p.url) &&
            taskIdOfUrl(p.url) === (key === "parent" ? parentOf(forTask) : forTask)
    );

// ------------------------------------------------------------------ host --

// Everything on the task manager that the preview reads and the test does
// not care about is a no-op; the pieces it writes to are real state.
const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

const host: {
    open: (task: TaskProps) => void;
    refuse: () => void;
} = { open: () => undefined, refuse: () => undefined };

const Host = ({ initialTask, hold }: { initialTask?: TaskProps; hold: boolean }) => {
    const [currentPreviewTask, setCurrentPreviewTask] = useState<TaskProps | undefined>(
        initialTask
    );
    const [currentPreviewTaskId, setCurrentPreviewTaskId] = useState<number>(
        initialTask ? Number(initialTask.id) : -1
    );
    const [taskComments, setTaskComments] = useState<unknown[]>([]);
    const [taskDependencies, setTaskDependencies] = useState<
        Record<number, { blocking: unknown[] }>
    >({});
    const [taskCommentLines, setTaskCommentLines] = useState(1);
    const [failure, setFailure] = useState<{ projectId: number; kind: string } | null>(null);
    host.refuse = () => setFailure({ projectId: 7, kind: "refused" });
    host.open = (task) => {
        setCurrentPreviewTaskId(Number(task.id));
        setCurrentPreviewTask(task);
    };

    const useTM = stubBag({
        currentPreviewTask,
        currentPreviewTaskId,
        setCurrentPreviewTask,
        setCurrentPreviewTaskId,
        currentPreviewKind: "task",
        currentPreviewMilestoneId: -1,
        previewLoadFailedTaskId: failure ? currentPreviewTaskId : null,
        previewLoadFailure: failure,
        allTasks: [],
        taskComments,
        setTaskComments,
        taskCommentLines,
        setTaskCommentLines,
        taskDependencies,
        // The task manager's own function, over this host's state: it joins
        // the open's landing like the real one, so the batch can complete.
        loadTaskDependenciesFor: (taskId: number, land?: (write: () => void) => void) =>
            loadTaskDependenciesInto(
                taskId,
                "test-token",
                (result) =>
                    setTaskDependencies((prev) => ({
                        ...prev,
                        [taskId]: result as { blocking: unknown[] },
                    })),
                land
            ),
    });
    return (
        <>
            <TaskPreview
                guardStaleTaskId={!hold}
                holdSwitchWithLoader={hold}
                myself={ME as never}
                setMyself={vi.fn()}
                socket={null}
                useCM={stubBag({}) as never}
                useNM={stubBag({ taskNoteMeta: undefined }) as never}
                usePM={stubBag({ teamProjects: [] }) as never}
                useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: [] }) as never}
                useTM={useTM as never}
                useUISM={stubBag({}) as never}
            />
        </>
    );
};

/** `initialTask`: the preview mounts with its task already open (a modal, the note page). */
const mount = (initialTask?: TaskProps, hold = true) =>
    render(
        <CssVarsProvider>
            <Host hold={hold} initialTask={initialTask} />
        </CssVarsProvider>
    );

const settle = () =>
    act(async () => {
        await Promise.resolve();
        await Promise.resolve();
    });

/** Open `task` the way a landed `loadTask` does, and let every effect run. */
const open = async (task: TaskProps) => {
    await act(async () => {
        host.open(task);
    });
    await settle();
};

/** Answer one request in its own `act`: one network response = one task. */
const answer = async (key: Key, forTask: number) => {
    const p = pendingFor(key, forTask);
    if (!p) {
        throw new Error(
            `no pending ${key} for ${forTask}; have ${network.pending.map((x) => x.url)}`
        );
    }
    network.pending.splice(network.pending.indexOf(p), 1);
    await act(async () => {
        p.resolve(payload(key, taskIdOfUrl(p.url)));
    });
    await settle();
};

// Answer whatever else the open asked for (activity, dependencies, children,
// deliveries, the parent). Where the side loaders land together (MIP-968), the
// comments and notes are written when the last of them has answered.
const answerRest = async (taskId: number) => {
    for (const key of ["activity", "dependencies", "children", "deliveries", "parent"] as const) {
        while (pendingFor(key, taskId)) await answer(key, taskId);
    }
};

const tabs = () => screen.getByTestId("tabs");
const shownTabs = () =>
    ["comments", "activities", "notes"].map((k) => Number(tabs().getAttribute(`data-${k}`)));
const deliveries = () => Number(screen.getByTestId("deliveries").getAttribute("data-count"));

/** What an earlier visit left on this device: sizes that differ from what the server answers. */
const seenBefore = async (taskId: number) => {
    device.set(taskId, makeTask(taskId));
    const keep = <K extends Parameters<typeof taskViewWriter>[2]>(part: K, value: unknown) =>
        taskViewWriter(ME, taskId, part)(value as never);
    await keep(
        "comments",
        rows(5, (i) => ({ commentId: i, taskId }))
    );
    await keep(
        "activities",
        rows(6, (i) => ({ id: i }))
    );
    await keep(
        "notes",
        rows(7, (i) => ({ id: i }))
    );
    await keep(
        "deliveries",
        rows(4, (i) => ({ id: i }))
    );
    await keep("childTasks", {
        tasks: [makeTask(taskId * 100, { title: "kept child" })],
        statusCounts: { Open: 1, Closed: 2 },
    });
};

/** What `loadTask` does for a task seen before: draw the copy from this device. */
const openFromDevice = async (taskId: number) => {
    const drawn = await cachedDraw.current!(ME as never, taskId);
    expect(drawn).not.toBeNull();
    await open(drawn!);
};

describe("a task drawn from this device", () => {
    beforeEach(async () => {
        network.all.length = 0;
        network.pending.length = 0;
        stubs.seen.length = 0;
        device.clear();
        localStorage.setItem("teamId", ME.teamId);
        await deleteDB(DB_NAME);
    });

    it("shows every side block before any load has answered, with no half-filled pane", async () => {
        const [a, b] = family(4);
        mount();
        await open(makeTask(a));
        await answer("comments", a);
        await answer("notes", a);
        await answerRest(a);
        await seenBefore(b);
        stubs.seen.length = 0;

        await openFromDevice(b);

        expect(pendingFor("comments", b)).toBeDefined(); // nothing has answered
        expect(shownTabs()).toEqual([5, 6, 7]);
        expect(deliveries()).toBe(4);
        expect(screen.getByText("kept child")).toBeInTheDocument();
        // The tab body went from A's data to B's in one step: never a mix of the two. (A's
        // hidden view is not rendered again while B is on its way, MIP-3032.)
        expect(stubs.seen).toContain("c5a6n7");
        expect(stubs.seen.every((s) => s === "c3a2n1" || s === "c5a6n7")).toBe(true);
    });

    it("puts the server's answers in place of what was drawn", async () => {
        const [, b] = family(5);
        await seenBefore(b);
        mount();
        await openFromDevice(b);

        await answer("comments", b);
        await answer("notes", b);
        await answerRest(b);

        expect(shownTabs()).toEqual([0, 4, 2]);
        expect(deliveries()).toBe(3);
        expect(screen.queryByText("kept child")).not.toBeInTheDocument();
    });

    it("keeps what was drawn when a refresh fails", async () => {
        const [, b] = family(6);
        await seenBefore(b);
        mount();
        await openFromDevice(b);

        for (const key of ["comments", "activity", "notes", "children"] as const) {
            const pending = pendingFor(key, b)!;
            network.pending.splice(network.pending.indexOf(pending), 1);
            await act(async () => pending.reject(new Error("offline")));
        }
        await answer("dependencies", b);
        await answer("deliveries", b);
        await settle();

        expect(shownTabs()).toEqual([5, 6, 7]);
        expect(screen.getByText("kept child")).toBeInTheDocument();
    });

    it.each([
        ["the task page", true, 7],
        ["a chat pane or a modal", false, 9],
    ])("takes the copy down on %s when the server refuses it", async (_, hold, n) => {
        const [, b] = family(n);
        await seenBefore(b);
        mount(undefined, hold);
        await openFromDevice(b);
        expect(screen.getByTestId("tabs")).toBeInTheDocument();

        await act(async () => host.refuse());
        await settle();

        expect(screen.queryByTestId("tabs")).not.toBeInTheDocument();
        expect(screen.queryByText("kept child")).not.toBeInTheDocument();
    });

    it("stops standing in for the loads after a while", async () => {
        const [, b] = family(10);
        await seenBefore(b);
        await cachedDraw.current!(ME as never, b);
        expect(cachedTaskViewOf(b)).toBeDefined();

        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(Date.now() + DRAWN_PARTS_MS);
        expect(cachedTaskViewOf(b)).toBeUndefined();
        vi.useRealTimers();
    });

    it("keeps the later click's parts when an earlier read finishes after it", async () => {
        const [a, b] = family(11);
        await seenBefore(a);
        await seenBefore(b);

        await Promise.all([
            cachedDraw.current!(ME as never, a),
            cachedDraw.current!(ME as never, b),
        ]);

        expect(cachedTaskViewOf(b)).toBeDefined();
        expect(cachedTaskViewOf(a)).toBeUndefined();
    });

    it("is not drawn when the table row is newer than the copy", async () => {
        const [, b] = family(12);
        await seenBefore(b);
        const row = { projectId: PROJECT.projectId, updatedAt: "2026-11-02 10:00:00" };

        expect(await cachedDraw.current!(ME as never, b, row as never)).toBeNull();
        expect(cachedTaskViewOf(b)).toBeUndefined();
    });

    it("is not drawn without a copy of this team's: it opens as a new task does", async () => {
        const [, b] = family(8);
        await seenBefore(b);

        expect(await cachedDraw.current!({ ...ME, teamId: "t2" } as never, b)).toBeNull();
        expect(await cachedDraw.current!(ME as never, b + 1)).toBeNull();
    });
});
