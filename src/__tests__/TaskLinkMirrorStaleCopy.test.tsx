/**
 * MIP-2907: opening a task whose copy is old must not save that copy. The PR links the
 * preview adds by itself (found for the task, or pasted in its description) are written
 * on their own, over the task as the server holds it.
 *
 * Same harness as TaskOpenSideLoaders: the real TaskPreview and TaskMainBlock.
 */
import { act, Profiler, ProfilerOnRenderCallback, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tryLoadLinkedPulls } from "../features/integrations/services/github";
import { TaskPreview } from "../features/tasks/components/contents/TaskPreview";
import { loadTaskDependenciesInto } from "../features/tasks/services/loadTaskDependencies";
import type { TaskProps } from "../types/tasks";

// ---------------------------------------------------------------- network --

type Pending = { url: string; resolve: (data: unknown) => void; reject: (e: unknown) => void };
const network = vi.hoisted(() => ({
    all: [] as { url: string }[],
    pending: [] as Pending[],
    puts: [] as Record<string, unknown>[],
    stored: undefined as unknown,
}));

vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({
        put: async (_url: string, data: Record<string, unknown>) => {
            network.puts.push(data);
            return { data: { task: {} } };
        },
        get: (url: string) =>
            new Promise((resolve, reject) => {
                // The task as the server holds it now; every side loader stays pending.
                if (url.startsWith("/task/getTask/")) return resolve({ data: [network.stored] });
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
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: vi.fn(async () => undefined),
    cacheFullTask: vi.fn(async () => undefined),
    invalidateCachedFullTask: vi.fn(async () => undefined),
}));

// GitHub lookups belong to MIP-967: they resolve at once and change nothing.
vi.mock("../features/integrations/services/github", () => ({
    tryLoadLinkedBranches: vi.fn(async () => null),
    tryLoadLinkedPulls: vi.fn(async () => null),
}));
vi.mock("../features/integrations/services/prStatusCache", () => ({
    getCachedOrFetchPrStatus: vi.fn(async () => ({ kind: "error" })),
}));

// -------------------------------------------------------- stubbed leaves --

// What the tab body was handed, one entry per render (a recorder, so a test
// can also assert what was NEVER shown).
const stubs = vi.hoisted(() => ({ seen: [] as string[] }));

vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: (p: { setTaskClosed: (closed: boolean) => void }) => (
        <button data-testid="close" onClick={() => p.setTaskClosed(true)} />
    ),
}));
vi.mock("../features/tasks/components/contents/base/TaskBodyBlock", () => ({
    TaskBodyBlock: (p: { setTaskBodyEdited: (edited: boolean) => void }) => (
        <button data-testid="type-and-undo" onClick={() => p.setTaskBodyEdited(true)} />
    ),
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
        priority: { code: 0, priority: "Low" },
        effortLevel: { code: 0, level: "Low" },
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

const KEYS = [
    "comments",
    "activity",
    "notes",
    "dependencies",
    "children",
    "deliveries",
    "parent",
] as const;
type Key = (typeof KEYS)[number];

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
    2: { comments: 1, activity: 4, notes: 2, dependencies: 2, deliveries: 3 },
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
const keyOf = (url: string): Key | undefined => KEYS.find((k) => ROUTE[k].test(url));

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
    deps: Record<number, { blocking: unknown[] }>;
    commits: number;
    preview?: TaskProps;
} = { open: () => undefined, deps: {}, commits: 0 };

const onRender: ProfilerOnRenderCallback = () => {
    host.commits += 1;
};

const Host = ({ initialTask }: { initialTask?: TaskProps }) => {
    const [currentPreviewTask, setCurrentPreviewTask] = useState<TaskProps | undefined>(
        initialTask
    );
    const [currentPreviewTaskId, setCurrentPreviewTaskId] = useState<number>(
        initialTask ? Number(initialTask.id) : -1
    );
    const [taskComments, setTaskComments] = useState<unknown[]>([]);
    const [taskCommentLines, setTaskCommentLines] = useState(1);
    const [taskDependencies, setTaskDependencies] = useState<
        Record<number, { blocking: unknown[] }>
    >({});
    host.deps = taskDependencies;
    host.preview = currentPreviewTask;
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
        previewLoadFailedTaskId: null,
        allTasks: [],
        taskComments,
        setTaskComments,
        taskCommentLines,
        setTaskCommentLines,
        taskDependencies,
        // The task manager's own function, over this host's state.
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
        <Profiler id="preview" onRender={onRender}>
            <TaskPreview
                myself={ME as never}
                setMyself={vi.fn()}
                socket={null}
                useCM={stubBag({}) as never}
                useNM={stubBag({ taskNoteMeta: undefined }) as never}
                usePM={stubBag({}) as never}
                useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: [] }) as never}
                useTM={useTM as never}
                useUISM={stubBag({}) as never}
                holdSwitchWithLoader
            />
        </Profiler>
    );
};

// ------------------------------------------------------------------ tests --

const PR = {
    html_url: "https://github.com/acme/app/pull/5",
    title: "Add the thing",
    owner: "acme",
    repo: "app",
    number: 5,
};
const LINK = { id: "l1", url: PR.html_url, title: PR.title, isGitHub: true, isAutoLinked: true };
const status = (name: string) =>
    ({ code: 0, status: name, color: "#0044c2", textColor: "white" }) as TaskProps["status"];
const withUrl = [
    { type: "paragraph", content: [{ type: "text", text: PR.html_url, styles: {} }] },
] as unknown as TaskProps["body"];

const open = async (task: TaskProps) => {
    render(
        <CssVarsProvider>
            <Host />
        </CssVarsProvider>
    );
    await act(async () => host.open(task));
    // Past the description mirror's 1 s debounce.
    await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
    });
};

describe("a task preview holding an old copy", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        network.puts.length = 0;
        network.pending.length = 0;
        vi.mocked(tryLoadLinkedPulls).mockResolvedValue(null);
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("writes only the links when a pull request is found for the task", async () => {
        vi.mocked(tryLoadLinkedPulls).mockResolvedValue([PR] as never);
        network.stored = makeTask(911, { status: status("Closed") });
        await open(makeTask(911, { status: status("WIP") }));

        expect(network.puts).toEqual([
            { task_id: 911, links: [expect.objectContaining({ url: PR.html_url })] },
        ]);
    });

    it("writes only the links for a pull request address in the description", async () => {
        network.stored = makeTask(921, { status: status("Closed"), body: withUrl });
        await open(makeTask(921, { status: status("WIP"), body: withUrl }));

        expect(network.puts).toEqual([
            { task_id: 921, links: [expect.objectContaining({ url: PR.html_url })] },
        ]);
    });

    it("writes nothing when the stored task already has the link", async () => {
        vi.mocked(tryLoadLinkedPulls).mockResolvedValue([PR] as never);
        network.stored = makeTask(931, { status: status("Closed"), links: [LINK] as never });
        await open(makeTask(931, { status: status("WIP") }));

        expect(network.puts).toEqual([]);
    });

    it("keeps links added elsewhere", async () => {
        vi.mocked(tryLoadLinkedPulls).mockResolvedValue([PR] as never);
        const other = { id: "o", url: "https://example.com/spec", title: "Spec" };
        network.stored = makeTask(941, { links: [other] as never });
        await open(makeTask(941));

        expect(network.puts).toEqual([
            { task_id: 941, links: [other, expect.objectContaining({ url: PR.html_url })] },
        ]);
    });

    it("does not bring back an address the stored description no longer has", async () => {
        network.stored = makeTask(951, { body: [] });
        await open(makeTask(951, { body: withUrl }));

        expect(network.puts).toEqual([]);
    });

    it("shows the link on a copy that agrees with the stored task", async () => {
        vi.mocked(tryLoadLinkedPulls).mockResolvedValue([PR] as never);
        network.stored = makeTask(961, { updatedAt: "2026-11-02 10:00:00" });
        await open(makeTask(961));

        expect(host.preview?.links).toEqual([expect.objectContaining({ url: PR.html_url })]);
    });

    it("does not hand an out-of-date copy on to the rest of the app", async () => {
        vi.mocked(tryLoadLinkedPulls).mockResolvedValue([PR] as never);
        network.stored = makeTask(971, { status: status("Closed") });
        const old = makeTask(971, { status: status("WIP") });
        await open(old);

        expect(host.preview).toBe(old);
    });

    it("writes only the links for a milestone's task in the ordinary preview", async () => {
        vi.mocked(tryLoadLinkedPulls).mockResolvedValue([PR] as never);
        network.stored = makeTask(981, { status: status("Closed"), isMilestone: true });
        await open(makeTask(981, { isMilestone: true }));

        expect(network.puts).toEqual([
            { task_id: 981, links: [expect.objectContaining({ url: PR.html_url })] },
        ]);
    });

    it("saves nothing on close when what was typed was undone", async () => {
        network.stored = makeTask(991);
        await open(makeTask(991));
        await act(async () => {
            fireEvent.click(screen.getByTestId("type-and-undo"));
        });
        await act(async () => {
            fireEvent.click(screen.getByTestId("close"));
        });

        expect(network.puts).toEqual([]);
    });
});
