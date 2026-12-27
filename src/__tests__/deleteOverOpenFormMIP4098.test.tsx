/** MIP-4098: the hint opens an older task over the new-task form. Deleting it there for good must
 * leave the form and its draft alone. */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

import { TaskTitleBlock } from "../features/tasks/components/contents/base/TaskTitleBlock";
import { enFull as en } from "../i18n/locales/en/full";

const deleteEmptyTask = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../services/notifications/notificationsContextState", () => ({
    useNotificationsContext: () => ({ isTargetMutedByKey: () => false }),
}));
vi.mock("../services/forceDelete", async (original) => ({
    ...(await original<object>()),
    forceDeleteTask: vi.fn(async () => {}),
}));
vi.mock("../features/tasks/services/deleteEmptyTask", () => ({ deleteEmptyTask }));
vi.mock("../components/ui/modal/ForceDeleteDialog", () => ({
    ForceDeleteDialog: (p: { open: boolean; onConfirm: () => Promise<void> }) =>
        p.open ? <button onClick={() => void p.onConfirm()}>confirm</button> : null,
}));

afterEach(cleanup);

it("a permanent delete in the dialog closes the dialog, not the form under it", async () => {
    const useTM = {
        // The form is open under the dialog.
        isCreatingTask: { flag: true },
        setIsCreatingTask: vi.fn(),
        setTaskDraft: vi.fn(),
        setIsTaskPreviewVisible: vi.fn(),
        setCurrentPreviewTaskId: vi.fn(),
        setIsTaskTableVisible: vi.fn(),
    };
    render(
        <MemoryRouter initialEntries={["/workspace/tasks"]}>
            <CssVarsProvider>
                <TaskTitleBlock
                    isPreviewMode={true}
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    setTaskTitle={vi.fn()}
                    taskTitle="An older task"
                    useCM={{ setIsMainChatVisible: vi.fn() } as never}
                    useNM={{ taskNoteMeta: [] } as never}
                    usePM={{} as never}
                    useTM={useTM as never}
                    useUISM={{} as never}
                    taskContent={
                        {
                            id: 42,
                            rootTaskId: 42,
                            title: "An older task",
                            project: { projectId: 7 },
                            status: { status: "Open" },
                        } as never
                    }
                    onDeleteTask={vi.fn()}
                />
            </CssVarsProvider>
        </MemoryRouter>
    );
    fireEvent.click(screen.getAllByLabelText("More options")[0]);
    fireEvent.click(screen.getByRole("menuitem", { name: en.common.forceDelete.menu }));
    fireEvent.click(screen.getByText("confirm"));
    await waitFor(() => expect(useTM.setIsTaskPreviewVisible).toHaveBeenCalledWith(false));
    expect(useTM.setIsCreatingTask).not.toHaveBeenCalled();
    expect(useTM.setTaskDraft).not.toHaveBeenCalled();
    expect(deleteEmptyTask).not.toHaveBeenCalled();
});
