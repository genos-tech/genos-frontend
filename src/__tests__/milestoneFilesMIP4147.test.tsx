/**
 * MIP-4147: files staged in the create form go to the new milestone's own task. One that fails is
 * named in a message; the milestone is made once and still opens.
 */
import { act, useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CreateTaskForm } from "../features/tasks/components/contents/CreateTaskForm";

const toastError = vi.hoisted(() => vi.fn());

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
    sendMilestoneCreatedMessage: vi.fn(async () => {}),
}));
vi.mock("../services/uploadLimit", () => ({ resolveUploadLimitBytes: vi.fn(async () => 1e6) }));
vi.mock("../components/ui/feedback/toastStore", () => ({ toast: { error: toastError } }));
vi.mock("../features/tasks/components/contents/base/TaskMainBlock", () => ({
    TaskMainBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateBodyBlock", () => ({
    TaskCreateBodyBlock: () => null,
}));
// Stages two files, as picking them in the box does.
vi.mock("../features/tasks/components/contents/base/TaskCreateAttachmentBlock", () => ({
    TaskCreateAttachmentBlock: (p: {
        taskContent: { attachments: unknown[] };
        setTaskContent: (value: unknown) => void;
    }) => (
        <button
            type="button"
            onClick={() =>
                p.setTaskContent({
                    ...p.taskContent,
                    attachments: ["a.txt", "b.txt"].map((name, i) => ({
                        attachment_id: -1 - i,
                        file: new File([name], name, { type: "text/plain" }),
                        name,
                        type: "text/plain",
                    })),
                })
            }
        >
            Stage files
        </button>
    ),
}));
vi.mock("../features/tasks/components/contents/base/TaskCreateFooter", () => ({
    TaskCreateFooter: () => null,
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

const createNewMilestone = vi.fn(async () => ({
    milestoneId: 3,
    taskId: 900,
    sprintId: null,
    assignees: [],
}));
const openMilestone = vi.fn();
const saveDraft = vi.fn();

const Form = () => {
    const [initialEmptyTaskId, setInitialEmptyTaskId] = useState<number>();
    const useTM = stubBag({
        isCreatingTask: { flag: true, creationKind: "milestone" },
        initialEmptyTaskId,
        setInitialEmptyTaskId,
        allTasks: [],
        projectTaskTemplates: [],
        templateDefaults: {},
        taskFieldRules: {},
        templatesDirty: false,
        setCurrentPreviewMilestoneId: openMilestone,
        setTaskDraft: saveDraft,
        // The title comes from a kept draft: the title field itself is not on screen here.
        getTaskDraft: () => ({
            taskContent: {
                project: { projectId: 7, projectName: "Proj" },
                status: { code: 0, status: "Open", color: "", textColor: "" },
                priority: { code: -1, priority: "", color: "", textColor: "" },
                effortLevel: { code: -1, level: "", color: "", textColor: "" },
                tags: [],
                links: [],
                attachments: [],
            },
            taskTitle: "Launch",
            body: [],
            assignee: null,
            reporter: ME,
            templateId: "milestone",
            savedAt: "2026-12-27T00:00:00Z",
        }),
    });
    return (
        <CreateTaskForm
            myself={ME as never}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({}) as never}
            useNM={stubBag({}) as never}
            useTEM={stubBag({ teamMemberProfiles: {}, teamMembers: [] }) as never}
            useTM={useTM as never}
            useUISM={stubBag({}) as never}
            usePM={
                stubBag({
                    currentProject: { projectId: 7, projectName: "Proj" },
                    teamProjects: [],
                }) as never
            }
            useSM={
                stubBag({ createNewMilestone, projectFolders: {}, projectSprints: {} }) as never
            }
        />
    );
};

const settle = () =>
    act(async () => {
        for (let i = 0; i < 40; i += 1) await Promise.resolve();
    });

/** The task and file name of each upload, in order. */
const sent: [unknown, string][] = [];
let refuse: string | null = null;

const createWithFiles = async () => {
    render(
        <CssVarsProvider>
            <Form />
        </CssVarsProvider>
    );
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Stage files" }));
    fireEvent.click(screen.getByRole("button", { name: /^Create Milestone/ }));
    await settle();
};

beforeEach(() => {
    sent.length = 0;
    refuse = null;
    createNewMilestone.mockClear();
    openMilestone.mockClear();
    toastError.mockClear();
    saveDraft.mockClear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: { body?: FormData }) => {
            if (!String(url).endsWith("/task/attachment/")) return new Response("{}");
            const body = init?.body as FormData;
            const name = (body.get("attached_file") as File).name;
            sent.push([body.get("task"), name]);
            return name === refuse
                ? new Response("{}", { status: 500 })
                : new Response(JSON.stringify({ attachment_id: sent.length, name }), {
                      status: 201,
                  });
        })
    );
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("files staged for a new milestone (MIP-4147)", () => {
    it("go to the milestone's own task before it opens", async () => {
        await createWithFiles();
        expect(sent).toEqual([
            ["900", "a.txt"],
            ["900", "b.txt"],
        ]);
        expect(openMilestone).toHaveBeenCalledWith(3);
        expect(toastError).not.toHaveBeenCalled();
    });

    it("Cancel waits, and a draft saved while they go up is cleared after", async () => {
        // The form's own delayed save (500 ms) must not run on the real clock: here the form stays
        // mounted after it closes, so on a busy machine that timer wrote the draft back after the
        // last clear (MIP-4227). The delayed save under test is the call made by hand below.
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        let answer: (r: Response) => void = () => {};
        const held = new Promise<Response>((resolve) => (answer = resolve));
        vi.mocked(fetch).mockImplementation(async (url) =>
            String(url).endsWith("/task/attachment/") ? held : new Response("{}")
        );
        await createWithFiles();
        expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
        saveDraft.mockClear();
        saveDraft({ taskTitle: "Launch" }); // the delayed save, during the upload
        await act(async () => answer(new Response("{}", { status: 500 })));
        // The milestone opens in the same step as the last clear of the draft.
        await vi.waitFor(() => expect(openMilestone).toHaveBeenCalled());
        await settle();
        expect(saveDraft).toHaveBeenLastCalledWith(null);
    });

    it("one that fails is named, the others still go, and the milestone is made once", async () => {
        refuse = "a.txt";
        await createWithFiles();
        expect(sent.map(([, name]) => name)).toEqual(["a.txt", "b.txt"]);
        expect(toastError).toHaveBeenCalledTimes(1);
        expect(toastError.mock.calls[0][0]).toContain("a.txt");
        expect(toastError.mock.calls[0][0]).not.toContain("b.txt");
        expect(toastError.mock.calls[0][1]).toMatchObject({ duration: null });
        expect(createNewMilestone).toHaveBeenCalledTimes(1);
        expect(openMilestone).toHaveBeenCalledWith(3);
    });
});
