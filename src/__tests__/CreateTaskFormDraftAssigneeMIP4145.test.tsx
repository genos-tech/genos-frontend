/**
 * MIP-4145: a restored draft with no assignee stays unassigned, in the avatar, the field and what
 * is created. A draft with an assignee restores that person.
 */
import { act, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CreateTaskForm } from "../features/tasks/components/contents/CreateTaskForm";

const seen = vi.hoisted(() => ({
    assignee: undefined as { userId: string } | null | undefined,
    content: undefined as { assignee?: { userId: string } | null } | undefined,
}));
const card = vi.hoisted(() => vi.fn(async (_input: unknown) => {}));

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "test-token" }) }));
vi.mock("../features/tasks/services/createEmptyTask", () => ({
    createEmptyTask: vi.fn(async () => 501),
}));
vi.mock("../features/tasks/services/loadProjectTaskTemplates", () => ({
    loadProjectTaskTemplates: vi.fn(async () => []),
}));
vi.mock("../features/tasks/services/projectTemplateDefaults", () => ({
    loadProjectTemplateDefaults: vi.fn(async () => ({})),
    saveProjectTemplateDefault: vi.fn(),
}));
vi.mock("../features/tasks/services/projectTaskFieldRules", () => ({
    loadProjectTaskFieldRules: vi.fn(async () => null),
}));
vi.mock("../features/tasks/services/updateTaskAutoCompleteOptions", () => ({
    updateTeamMembersOptions: vi.fn(),
    updateProjectOptions: vi.fn(),
    updateTagOptions: vi.fn(),
}));
vi.mock("../features/tasks/sprint-milestone/services", () => ({
    sendMilestoneCreatedMessage: card,
}));
vi.mock("../features/tasks/components/contents/base/TaskMainBlock", () => ({
    TaskMainBlock: (p: {
        assignee: typeof seen.assignee;
        taskContent: NonNullable<typeof seen.content>;
    }) => {
        seen.assignee = p.assignee;
        seen.content = p.taskContent;
        return null;
    },
}));
vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateBodyBlock", () => ({
    TaskCreateBodyBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateAttachmentBlock", () => ({
    TaskCreateAttachmentBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateFooter", () => ({
    TaskCreateFooter: () => null,
}));
vi.mock("../features/tasks/components/modals/ModalManageTaskTemplates", () => ({
    ModalManageTaskTemplates: () => null,
}));

const ME = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" };
const SAM = { userId: "u2", teamId: "t1", userName: "Sam", userEmail: "sam@x.io" };

const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

const draftFor = (assignee: typeof SAM | null) => ({
    taskContent: {
        id: 400,
        project: { projectId: 7, projectName: "Proj" },
        title: "Kept",
        body: [],
        assignee,
        reporter: ME,
        status: { code: 0, status: "Open", color: "", textColor: "" },
        priority: { code: -1, priority: "", color: "", textColor: "" },
        effortLevel: { code: -1, level: "", color: "", textColor: "" },
        tags: [],
        links: [],
        attachments: [],
    },
    taskTitle: "Kept",
    body: [],
    assignee,
    reporter: ME,
    templateId: "default",
    savedAt: "2026-12-27T00:00:00Z",
});

const createNewMilestone = vi.fn(async (_input: { assigneeIds: string[] }, _opts?: unknown) => ({
    milestoneId: 3,
    taskId: 900,
    sprintId: null,
    assignees: [],
}));

const Form = ({ kind, assignee }: { kind: string; assignee: typeof SAM | null }) => {
    const [initialEmptyTaskId, setInitialEmptyTaskId] = useState<number>();
    const useTM = stubBag({
        isCreatingTask: { flag: true, creationKind: kind },
        initialEmptyTaskId,
        setInitialEmptyTaskId,
        allTasks: [],
        projectTaskTemplates: [],
        templateDefaults: {},
        taskFieldRules: {},
        templatesDirty: false,
        getTaskDraft: () => draftFor(assignee),
    });
    return (
        <CreateTaskForm
            myself={ME as never}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({}) as never}
            useNM={stubBag({}) as never}
            usePM={
                stubBag({
                    currentProject: { projectId: 7, projectName: "Proj" },
                    teamProjects: [],
                }) as never
            }
            useSM={
                stubBag({
                    createNewMilestone,
                    projectFolders: {},
                    projectSprints: {},
                }) as never
            }
            useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: [] }) as never}
            useTM={useTM as never}
            useUISM={stubBag({}) as never}
        />
    );
};

const settle = () =>
    act(async () => {
        for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });

const open = async (kind: string, assignee: typeof SAM | null) => {
    render(
        <CssVarsProvider>
            <Form assignee={assignee} kind={kind} />
        </CssVarsProvider>
    );
    await settle();
};

const createMilestone = async () => {
    fireEvent.click(screen.getByRole("button", { name: /^Create Milestone/ }));
    await settle();
};

beforeEach(() => {
    seen.assignee = undefined;
    seen.content = undefined;
    createNewMilestone.mockClear();
    card.mockClear();
});

describe("a restored draft keeps who it was assigned to (MIP-4145)", () => {
    it("a task draft with no assignee stays unassigned", async () => {
        await open("task", null);
        expect(seen.assignee).toBeNull();
        expect(seen.content?.assignee).toBeNull();
    });

    it("a task draft with an assignee restores that person", async () => {
        await open("task", SAM);
        expect(seen.assignee).toEqual(SAM);
        expect(seen.content?.assignee).toEqual(SAM);
    });

    it("a milestone from a draft with no assignee is created unassigned", async () => {
        await open("milestone", null);
        await createMilestone();
        expect(createNewMilestone.mock.calls[0][0].assigneeIds).toEqual([]);
        // The card in the thread it came from says the same.
        expect(card.mock.calls[0][0]).toMatchObject({ assignees: [] });
    });

    it("a milestone from a draft with an assignee is created for that person", async () => {
        await open("milestone", SAM);
        await createMilestone();
        expect(createNewMilestone.mock.calls[0][0].assigneeIds).toEqual(["u2"]);
        expect(card.mock.calls[0][0]).toMatchObject({ assignees: [SAM] });
    });
});
