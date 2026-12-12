/**
 * MIP-1415: a milestone's dependency edges never showed in its preview.
 *
 * A milestone's edges are stored on its BACKING task, and the dependency block
 * and the Manage dependencies modal read `useTM.taskDependencies[backing id]`.
 * The task preview's own loader keys on `useTM.currentPreviewTask`, which
 * opening a milestone clears, so nothing filled that entry. The milestone
 * preview now loads it itself.
 *
 * The REAL `TaskPreview` (milestone mode) is mounted, with the leaves stubbed
 * the way `TaskOpenSideLoaders.test.tsx` does; the network is recorded by URL.
 */
import { act, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskPreview } from "../features/tasks/components/contents/TaskPreview";
import { loadSpecificTask } from "../features/tasks/services/loadSpecificTask";
import { loadTaskDependenciesInto } from "../features/tasks/services/loadTaskDependencies";
import { rememberProjectTags } from "../features/tasks/services/projectTagsMemory";

type Pending = { url: string; resolve: (data: unknown) => void; reject: (e: unknown) => void };
const network = vi.hoisted(() => ({
    all: [] as { url: string }[],
    pending: [] as Pending[],
    token: "test-token",
}));

vi.mock("../services/api", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../services/api")>()),
    authApi: () => ({
        get: (url: string) =>
            new Promise((resolve, reject) => {
                network.all.push({ url });
                network.pending.push({ url, resolve: (data) => resolve({ data }), reject });
            }),
    }),
}));

vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: network.token }),
}));

// Reads of the IndexedDB task cache: always a miss, so the parent task goes to
// the network and shows up in the request list.
vi.mock("../db/services/task-full.service", () => ({
    getCachedFullTask: vi.fn(async () => undefined),
    cacheFullTask: vi.fn(async () => undefined),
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

vi.mock("../features/tasks/services/loadSpecificTask", () => ({
    // The backing task's own copy: not under test, never answers.
    loadSpecificTask: vi.fn(() => new Promise(() => undefined)),
}));

const optionReads = vi.hoisted(() => ({ members: vi.fn(), projects: vi.fn(), tags: vi.fn() }));
vi.mock("../features/tasks/services/updateTaskAutoCompleteOptions", () => ({
    updateTeamMembersOptions: optionReads.members,
    updateProjectOptions: optionReads.projects,
    updateTagOptions: optionReads.tags,
}));

// ------------------------------------------------------------------ data --

const PROJECT = { projectId: 7, projectName: "Proj" };
const ME = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" };

// Ids unique to this file: the dependency request cache lives at module level.
const makeMilestone = (
    milestoneId: number,
    taskId: number,
    tsUpdatedAt = "2026-11-01 10:00:00"
) => ({
    milestoneId,
    taskId,
    displayId: `PRJ-${taskId}`,
    projectId: PROJECT.projectId,
    teamId: "t1",
    sprintId: null,
    folderId: null,
    reporterId: null,
    reporter: null,
    title: `Milestone ${milestoneId}`,
    description: [],
    status: "Blocked",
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
    tsCreatedAt: tsUpdatedAt,
    tsUpdatedAt,
    tasksTotal: 0,
    tasksClosed: 0,
});

const depUrls = () =>
    network.all.map((r) => r.url).filter((u) => /^\/task\/dependency\/list\//.test(u));
const taskIdOf = (url: string) =>
    Number(new URLSearchParams(url.split("?")[1] ?? "").get("task_id"));

// ------------------------------------------------------------------ host --

const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

const host: {
    openMilestone: (milestoneId: number) => void;
    deps: Record<number, unknown>;
    loads: number[];
    refreshes: number;
    reloadDeps: (taskId: number) => unknown;
} = {
    openMilestone: () => undefined,
    deps: {},
    loads: [],
    refreshes: 0,
    reloadDeps: () => undefined,
};

/** `held`: the app already has the member, project and tag lists, as after any boot. */
const Host = ({
    milestones,
    held = false,
}: {
    milestones: ReturnType<typeof makeMilestone>[];
    held?: boolean;
}) => {
    const [previewMilestoneId, setPreviewMilestoneId] = useState<number>(
        milestones[0].milestoneId
    );
    const [projectMilestones, setProjectMilestones] = useState({
        [PROJECT.projectId]: milestones,
    });
    const [taskDependencies, setTaskDependencies] = useState<Record<number, unknown>>({});
    host.deps = taskDependencies;
    host.openMilestone = setPreviewMilestoneId;

    const useTM = stubBag({
        currentPreviewTask: undefined,
        currentPreviewTaskId: -1,
        currentPreviewKind: "milestone",
        currentPreviewMilestoneId: previewMilestoneId,
        previewLoadFailedTaskId: null,
        allTasks: [],
        taskComments: [],
        taskCommentLines: 1,
        taskDependencies,
        loadTaskDependenciesFor: (taskId: number, land?: (write: () => void) => void) => {
            host.loads.push(taskId);
            return loadTaskDependenciesInto(
                taskId,
                "test-token",
                (result) => setTaskDependencies((prev) => ({ ...prev, [taskId]: result })),
                land
            );
        },
    });
    host.reloadDeps = useTM.loadTaskDependenciesFor;
    const useSM = stubBag({
        projectMilestones,
        convertedMilestones: {},
        projectSprints: {},
        // A re-pull hands back a NEW milestone object for the same backing task,
        // the way the real `refreshMilestone` upserts the server's copy.
        refreshMilestone: (milestoneId: number) => {
            host.refreshes += 1;
            setProjectMilestones((prev) => ({
                ...prev,
                [PROJECT.projectId]: prev[PROJECT.projectId].map((m) =>
                    m.milestoneId === milestoneId ? { ...m } : m
                ),
            }));
        },
        isMilestoneFavorited: () => false,
    });
    const usePM = stubBag({
        currentProject: PROJECT,
        teamProjects: held ? [PROJECT] : [],
    });
    return (
        <TaskPreview
            myself={ME as never}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({}) as never}
            useNM={stubBag({ taskNoteMeta: undefined }) as never}
            usePM={usePM as never}
            useSM={useSM as never}
            useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: held ? [ME] : [] }) as never}
            useTM={useTM as never}
            useUISM={stubBag({}) as never}
        />
    );
};

const mount = (milestones: ReturnType<typeof makeMilestone>[], held = false) =>
    render(
        <CssVarsProvider>
            <Host held={held} milestones={milestones} />
        </CssVarsProvider>
    );

const settle = () =>
    act(async () => {
        for (let i = 0; i < 5; i += 1) await Promise.resolve();
    });

const answerDeps = async (taskId: number, blockedBy = [{ id: 1, taskId: 999 }]) => {
    const p = network.pending.find(
        (r) => /^\/task\/dependency\/list\//.test(r.url) && taskIdOf(r.url) === taskId
    );
    if (!p) throw new Error(`no pending dependency request for ${taskId}`);
    network.pending.splice(network.pending.indexOf(p), 1);
    await act(async () => {
        p.resolve({ blocking: [], blockedBy });
    });
    await settle();
};

beforeEach(() => {
    network.all.length = 0;
    network.pending.length = 0;
    network.token = "test-token";
    host.loads = [];
    host.refreshes = 0;
});
afterEach(() => {
    vi.clearAllMocks();
});

describe("milestone preview loads its backing task's dependencies (MIP-1415)", () => {
    it("opening a milestone requests the backing task's edges, once", async () => {
        mount([makeMilestone(14151, 141510)]);
        await settle();
        expect(depUrls().map(taskIdOf)).toEqual([141510]);
        await answerDeps(141510);
        expect(host.deps[141510]).toEqual({ blocking: [], blockedBy: [{ id: 1, taskId: 999 }] });
    });

    it("re-pulls the milestone when the edges change, not when they first arrive", async () => {
        mount([makeMilestone(14152, 141520)]);
        await settle();
        const refreshesBefore = host.refreshes;
        await answerDeps(141520);
        // The open has just pulled the milestone.
        expect(host.refreshes).toBe(refreshesBefore);
        await act(async () => {
            void host.reloadDeps(141520);
        });
        await answerDeps(141520, [{ id: 2, taskId: 998 }]);
        await settle();
        // One re-pull, which hands back a new milestone object with the same backing
        // task id, so no further dependency load (no loop).
        expect(host.refreshes).toBe(refreshesBefore + 1);
        expect(host.loads).toEqual([141520, 141520]);
    });

    it("pulls the milestone once and asks for no member or project list again", async () => {
        mount([makeMilestone(14155, 141550)]);
        await settle();
        await answerDeps(141550);
        expect(host.refreshes).toBe(1);
        // One of each: the surrounding task preview's.
        expect(optionReads.members).toHaveBeenCalledTimes(1);
        expect(optionReads.projects).toHaveBeenCalledTimes(1);
    });

    it("asks for the lists again on a milestone opened later", async () => {
        const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
        mount([makeMilestone(14156, 141560), makeMilestone(14157, 141570)]);
        await settle();
        now.mockReturnValue(1_060_000);
        await act(async () => {
            host.openMilestone(14157);
        });
        await settle();
        expect(optionReads.members).toHaveBeenCalledTimes(2);
        expect(optionReads.projects).toHaveBeenCalledTimes(2);
        now.mockRestore();
    });

    // MIP-3000: a switch must not ask again for what is already here. The one member and
    // project read is the surrounding task preview's, made once when it mounted.
    it("with the lists held, switching milestones asks for none of them", async () => {
        const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
        rememberProjectTags(ME.teamId, PROJECT.projectId, [{ tagName: "bug" } as never]);
        mount([makeMilestone(14158, 141580), makeMilestone(14159, 141590)], true);
        await settle();
        for (const [index, id] of [14159, 14158, 14159].entries()) {
            now.mockReturnValue(1_060_000 + index * 60_000);
            const refreshes = host.refreshes;
            await act(async () => {
                host.openMilestone(id);
            });
            await settle();
            // The milestone itself is read once per switch.
            expect(host.refreshes).toBe(refreshes + 1);
        }
        expect(optionReads.members).toHaveBeenCalledTimes(1);
        expect(optionReads.projects).toHaveBeenCalledTimes(1);
        expect(optionReads.tags).not.toHaveBeenCalled();
        now.mockRestore();
    });

    it("switching to another milestone loads that milestone's edges", async () => {
        mount([makeMilestone(14153, 141530), makeMilestone(14154, 141540)]);
        await settle();
        await answerDeps(141530);
        await act(async () => {
            host.openMilestone(14154);
        });
        await settle();
        expect(host.loads).toEqual([141530, 141540]);
        await answerDeps(141540);
        expect(host.deps[141540]).toBeDefined();
    });
});

// Lint (exhaustive-deps): the milestone's loaders read the token and the managers
// through a ref.
describe("milestone preview: a refreshed token", () => {
    it("reloads nothing, and the next milestone's loads carry it", async () => {
        const milestones = [makeMilestone(71, 710), makeMilestone(72, 720)];
        const view = mount(milestones);
        await settle();
        network.all.length = 0;
        vi.mocked(loadSpecificTask).mockClear();
        optionReads.members.mockClear();
        optionReads.projects.mockClear();
        optionReads.tags.mockClear();

        network.token = "fresh-token";
        view.rerender(
            <CssVarsProvider>
                <Host milestones={milestones} />
            </CssVarsProvider>
        );
        await settle();
        expect(network.all).toEqual([]);
        expect(loadSpecificTask).not.toHaveBeenCalled();
        expect(optionReads.members).not.toHaveBeenCalled();
        expect(optionReads.projects).not.toHaveBeenCalled();
        expect(optionReads.tags).not.toHaveBeenCalled();

        await act(async () => host.openMilestone(72));
        await settle();
        expect(vi.mocked(loadSpecificTask).mock.calls[0].slice(1, 4)).toEqual([
            PROJECT.projectId,
            720,
            "fresh-token",
        ]);
    });
});
