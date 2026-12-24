/**
 * The new-task form's stored draft is cleared at sign-out (MIP-3673), and a form still on screen
 * cannot put it back. A team switch and the same person signing in keep it.
 */

import { useState } from "react";
import { CssVarsProvider } from "@mui/joy/styles";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthContext } from "../context/authState";
import { SignInForm } from "../features/admin/components/SignInForm";
import { joinTeam } from "../features/admin/services/joinTeam";
import { signIn } from "../features/admin/services/signin";
import { switchTeam } from "../features/admin/services/switchTeam";
import { CreateTaskForm } from "../features/tasks/components/contents/CreateTaskForm";
import { useTaskManagement, type TaskDraft } from "../hooks/tasks/useTaskManagement";
import { enFull as en } from "../i18n/locales/en/full";
import { clearSignOutLocalStorage } from "../utils/signOutLeftovers";

vi.mock("../features/admin/services/signin", () => ({ signIn: vi.fn() }));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam: vi.fn() }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue(null),
    noteAccountMark: vi.fn(),
    privateProfileFromWire: vi.fn(),
    setPrivateProfile: vi.fn(),
}));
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
vi.mock("../features/tasks/components/contents/base/TaskMainBlock", () => ({
    TaskMainBlock: () => null,
}));
vi.mock("../features/tasks/components/contents/base/TaskTitleBlock", () => ({
    TaskTitleBlock: (p: { setTaskTitle: (title: string) => void }) => (
        <input aria-label="title" onChange={(e) => p.setTaskTitle(e.target.value)} />
    ),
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

const KEY = "createTaskForm:draft:v1";
const ME = { userId: "u1", teamId: "t1", userName: "Me", userEmail: "me@x.io" };

const draft = () =>
    ({
        taskTitle: "Half typed",
        body: [],
        savedAt: new Date().toISOString(),
    }) as never as TaskDraft;

const stubBag = <T extends object>(base: T): T =>
    new Proxy(base, {
        get: (target, prop) => {
            if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
            if (typeof prop === "symbol") return undefined;
            return () => undefined;
        },
    });

/** The real create form, saving its draft through the real task state. */
const Form = () => {
    const tm = useTaskManagement(ME as never, "token");
    const [initialEmptyTaskId, setInitialEmptyTaskId] = useState<number>();
    const usePM = stubBag({
        currentProject: { projectId: 7, projectName: "Proj" },
        teamProjects: [],
    });
    const useTEM = stubBag({ teamMemberProfiles: {}, teamMembers: [] });
    const useTM = stubBag({
        isCreatingTask: { flag: true, creationKind: "task" },
        initialEmptyTaskId,
        setInitialEmptyTaskId,
        allTasks: [],
        projectTaskTemplates: [],
        templateDefaults: {},
        taskFieldRules: {},
        templatesDirty: false,
        // Nothing restored: each form here starts empty.
        getTaskDraft: () => null,
        setTaskDraft: tm.setTaskDraft,
    });
    return (
        <CreateTaskForm
            myself={ME as never}
            setMyself={vi.fn()}
            socket={null}
            useCM={stubBag({}) as never}
            useNM={stubBag({}) as never}
            usePM={usePM as never}
            useTEM={useTEM as never}
            useTM={useTM as never}
            useUISM={stubBag({}) as never}
        />
    );
};

const form = () => (
    <CssVarsProvider>
        <AuthContext.Provider value={{ accessToken: "token", setAccessToken: vi.fn() }}>
            <Form />
        </AuthContext.Provider>
    </CssVarsProvider>
);

const type = (title: string) =>
    fireEvent.change(screen.getByLabelText("title"), { target: { value: title } });
const stored = () => localStorage.getItem(KEY);

/** Past the form's half-second pause before it saves. */
const pause = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 700)));

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    localStorage.setItem("isSigningIn", "yes");
    localStorage.setItem("userId", "u1");
});

describe("the new-task draft", () => {
    it("is cleared by the sign-out clean-up", () => {
        localStorage.setItem(KEY, JSON.stringify(draft()));
        clearSignOutLocalStorage();
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it("is not written back by a form still on screen as the sign-out clears it", async () => {
        render(form());
        await waitFor(() => expect(stored()).not.toBeNull(), { timeout: 3000 });
        type("Half typed");
        await pause();
        expect(stored()).toContain("Half typed");

        // Typed just before: the save is still waiting out its pause.
        type("Half typed, then more");
        clearSignOutLocalStorage();
        await pause();

        expect(stored()).toBeNull();
    });

    it("is saved again by a form opened after the next sign-in", async () => {
        clearSignOutLocalStorage();
        render(form());
        await waitFor(() => expect(stored()).not.toBeNull(), { timeout: 3000 });
    });

    it("is not stored by a late call after a sign-out, and can still be removed", () => {
        // A form has been opened in this session.
        const first = render(form());
        first.unmount();
        const { result } = renderHook(() => useTaskManagement(ME as never, "token"));
        act(() => result.current.setTaskDraft(draft()));
        expect(localStorage.getItem(KEY)).not.toBeNull();

        clearSignOutLocalStorage();
        act(() => result.current.setTaskDraft(draft()));
        expect(localStorage.getItem(KEY)).toBeNull();
        act(() => result.current.setTaskDraft(null));
        expect(result.current.getTaskDraft()).toBeNull();
    });

    it("stays through a team switch", async () => {
        localStorage.setItem(KEY, JSON.stringify(draft()));
        vi.mocked(joinTeam).mockResolvedValue({} as never);

        await switchTeam({
            accessToken: "token",
            myself: ME as never,
            setMyself: vi.fn(),
            teamId: "t2",
            teamName: "Two",
        });

        expect(localStorage.getItem("teamId")).toBe("t2");
        expect(localStorage.getItem(KEY)).not.toBeNull();
    });

    it.each([
        ["stays when the same person signs in", "u1", true],
        ["is gone when another person signs in", "u2", false],
    ])("%s", async (_, userId, kept) => {
        localStorage.setItem("isSigningIn", "");
        localStorage.setItem(KEY, JSON.stringify(draft()));
        vi.mocked(signIn).mockResolvedValue({ access: "a", user_id: userId } as never);
        render(
            <CssVarsProvider>
                <AuthContext.Provider value={{ accessToken: null, setAccessToken: vi.fn() }}>
                    <MemoryRouter>
                        <SignInForm />
                    </MemoryRouter>
                </AuthContext.Provider>
            </CssVarsProvider>
        );
        const c = en.admin.auth.signIn;
        const email = await screen.findByPlaceholderText(c.emailPlaceholder);
        fireEvent.change(email, { target: { value: "pat@example.com" } });
        fireEvent.change(screen.getByPlaceholderText(c.passwordPlaceholder), {
            target: { value: "pw" },
        });

        await act(async () => {
            fireEvent.submit(email.closest("form")!);
        });

        await waitFor(() => expect(localStorage.getItem("isSigningIn")).toBe("yes"));
        expect(localStorage.getItem(KEY) !== null).toBe(kept);
    });
});
