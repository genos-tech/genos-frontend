/**
 * Lint (exhaustive-deps): the create form's loaders and its seeding of the new
 * task read the user, token and managers through a ref. A renewed token or
 * manager object loads and reseeds nothing; the next load uses the newest.
 */
import { act, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CreateTaskForm } from "../features/tasks/components/contents/CreateTaskForm";

const seen = vi.hoisted(() => ({
    token: "test-token",
    content: [] as { id?: number; parentTaskId?: number | null; threadId?: unknown }[],
    intent: {} as Record<string, unknown>,
    draft: null as Record<string, unknown> | null,
    /** What the hint under the title was last asked about. */
    hinted: "",
    setTitle: (_: string) => {},
    setCreating: (_: boolean) => {},
}));
const calls = vi.hoisted(() => ({
    templates: vi.fn(async () => []),
    defaults: vi.fn(async () => ({})),
    rules: vi.fn(async () => null),
    members: vi.fn(),
    projects: vi.fn(),
    tags: vi.fn(),
    emptyTask: vi.fn(async () => 501),
    newMilestone: vi.fn(async () => null),
}));

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: seen.token }) }));
vi.mock("../features/tasks/services/createEmptyTask", () => ({
    createEmptyTask: calls.emptyTask,
}));
vi.mock("../features/tasks/services/loadProjectTaskTemplates", () => ({
    loadProjectTaskTemplates: calls.templates,
}));
vi.mock("../features/tasks/services/projectTemplateDefaults", () => ({
    loadProjectTemplateDefaults: calls.defaults,
    saveProjectTemplateDefault: vi.fn(),
}));
vi.mock("../features/tasks/services/projectTaskFieldRules", () => ({
    loadProjectTaskFieldRules: calls.rules,
}));
vi.mock("../features/tasks/services/updateTaskAutoCompleteOptions", () => ({
    updateTeamMembersOptions: calls.members,
    updateProjectOptions: calls.projects,
    updateTagOptions: calls.tags,
}));
vi.mock("../features/tasks/components/contents/base/TaskMainBlock", () => ({
    TaskMainBlock: (p: { taskContent: (typeof seen.content)[number] }) => {
        seen.content.push(p.taskContent);
        return null;
    },
}));
vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: (p: { setTaskTitle: (title: string) => void }) => {
        seen.setTitle = p.setTaskTitle;
        return null;
    },
}));
vi.mock("../features/tasks/titleHint/titleHintSwitch", () => ({ useTitleHintOn: () => true }));
vi.mock("../features/tasks/titleHint/SimilarTaskHint", () => ({
    SimilarTaskHint: (p: { title: string }) => {
        seen.hinted = p.title;
        return null;
    },
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateBodyBlock", () => ({
    TaskCreateBodyBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateAttachmentBlock", () => ({
    TaskCreateAttachmentBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateFooter", () => ({
    TaskCreateFooter: (p: { setIsCreatingTask: (creating: boolean) => void }) => {
        seen.setCreating = p.setIsCreatingTask;
        return null;
    },
}));
vi.mock("../features/tasks/components/modals/ModalManageTaskTemplates", () => ({
    ModalManageTaskTemplates: () => null,
}));

const ME = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" };

const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

/** New manager objects on every render, as the app's hooks hand out. */
const Form = ({ projectId }: { projectId: number }) => {
    const [initialEmptyTaskId, setInitialEmptyTaskId] = useState<number>();
    const usePM = stubBag({
        currentProject: { projectId, projectName: "Proj" },
        teamProjects: [],
    });
    const useTEM = stubBag({ teamMemberProfiles: {}, teamMembers: [] });
    const useTM = stubBag({
        isCreatingTask: { flag: true, creationKind: "task", ...seen.intent },
        initialEmptyTaskId,
        setInitialEmptyTaskId,
        allTasks: [],
        projectTaskTemplates: [],
        templateDefaults: {},
        taskFieldRules: {},
        templatesDirty: false,
        getTaskDraft: () => seen.draft,
    });
    const useSM = stubBag({
        createNewMilestone: calls.newMilestone,
        projectFolders: {},
        projectMilestones: {},
        projectSprints: {},
    });
    return (
        <CreateTaskForm
            myself={ME as never}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({}) as never}
            useNM={stubBag({}) as never}
            usePM={usePM as never}
            useSM={useSM as never}
            useTEM={useTEM as never}
            useTM={useTM as never}
            useUISM={stubBag({}) as never}
        />
    );
};

const form = (projectId: number) => (
    <CssVarsProvider>
        <Form projectId={projectId} />
    </CssVarsProvider>
);

const settle = () =>
    act(async () => {
        for (let i = 0; i < 5; i += 1) await Promise.resolve();
    });

beforeEach(() => {
    seen.token = "test-token";
    seen.content.length = 0;
    seen.intent = {};
    seen.draft = null;
    Object.values(calls).forEach((c) => c.mockClear());
});

describe("create form: loaders and seeding", () => {
    it("a renewed token and managers reload nothing; a project change uses the new token", async () => {
        const view = render(form(7));
        await settle();
        expect(seen.content.at(-1)?.id).toBe(501);
        for (const c of [calls.templates, calls.members, calls.projects, calls.tags]) {
            expect(c).toHaveBeenCalledTimes(1);
        }
        const seeded = seen.content.at(-1);

        seen.token = "fresh-token";
        view.rerender(form(7));
        await settle();
        for (const c of [calls.templates, calls.members, calls.projects, calls.tags]) {
            expect(c).toHaveBeenCalledTimes(1);
        }
        // Not seeded again: the same object is on screen.
        expect(seen.content.at(-1)).toBe(seeded);

        view.rerender(form(8));
        await settle();
        expect(calls.templates).toHaveBeenLastCalledWith(ME, 8, "fresh-token");
        expect(calls.rules).toHaveBeenLastCalledWith(ME, 8, "fresh-token");
    });

    it("a create asked for over an open form moves the links to the new intent (MIP-653)", async () => {
        seen.intent = { parentTaskId: 12, rootTaskId: 12 };
        const view = render(form(7));
        await settle();
        expect(seen.content.at(-1)).toMatchObject({ parentTaskId: 12, threadId: null });
        seen.intent = {
            parentTaskId: null,
            rootTaskId: null,
            fromThread: { chatType: 1, chatId: "c1", threadId: "t1" },
        };
        view.rerender(form(7));
        await settle();
        expect(seen.content.at(-1)).toMatchObject({
            id: 501,
            parentTaskId: null,
            chatId: "c1",
            threadId: "t1",
        });
    });

    it("a milestone names the empty task the form saved, which has counted (MIP-4131)", async () => {
        seen.intent = { creationKind: "milestone" };
        seen.draft = { taskTitle: "Launch", body: [] };
        const view = render(form(7));
        await settle();
        await act(async () => view.getByRole("button", { name: /create milestone/i }).click());
        expect(calls.newMilestone).toHaveBeenCalledWith(
            expect.objectContaining({ title: "Launch", draftTaskId: 501 }),
            expect.anything()
        );
    });

    it("looks for a similar task only until Create is pressed: the new one is no double (MIP-4098)", async () => {
        render(form(7));
        await settle();
        act(() => seen.setTitle("CSV export"));
        expect(seen.hinted).toBe("CSV export");
        act(() => seen.setCreating(true));
        expect(seen.hinted).toBe("");
        // It failed: the form is still there.
        act(() => seen.setCreating(false));
        expect(seen.hinted).toBe("CSV export");
    });
});
