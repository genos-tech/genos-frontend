/**
 * "Remind me…" on a task or milestone (MIP-3058): the menu item and chip, the dialog's
 * starting value, the fired card and the notice.
 */

import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { reminderParts } from "../features/inbox/components/inboxReminder";
import { TaskTitleBlock } from "../features/tasks/components/contents/base/TaskTitleBlock";
import { resetTaskReminders } from "../features/tasks/reminders/taskReminderStore";
import { enFull as en } from "../i18n/locales/en/full";
import { isReminderTag, reminderIntentId } from "../services/notifications/reminderNotice";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock("../services/api", async (original) => ({
    ...(await original<object>()),
    authApi: () => api,
}));
vi.mock("../context/authState", () => ({
    useAuth: () => ({ accessToken: "t" }),
    useOptionalAccessToken: () => "t",
}));
vi.mock("../services/notifications/notificationsContextState", () => ({
    useNotificationsContext: () => null,
}));
vi.mock("../features/tasks/diagram/components/LazyTaskDiagram", () => ({
    LazyTaskDiagram: () => <div />,
}));

afterEach(() => {
    cleanup();
    resetTaskReminders();
    vi.clearAllMocks();
});

const IN_TWO_DAYS = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

const renderHeader = () =>
    render(
        <MemoryRouter initialEntries={["/workspace/tasks"]}>
            <CssVarsProvider>
                <TaskTitleBlock
                    isPreviewMode={true}
                    myself={{ userId: "u1", teamId: "t1" } as never}
                    setTaskTitle={vi.fn()}
                    taskTitle="A task"
                    useCM={{} as never}
                    useNM={{ taskNoteMeta: [] } as never}
                    usePM={{} as never}
                    useTM={{ isCreatingTask: { flag: false } } as never}
                    useUISM={{} as never}
                    taskContent={
                        { id: 42, title: "A task", status: { status: "Closed" } } as never
                    }
                />
            </CssVarsProvider>
        </MemoryRouter>
    );

const openFromMenu = (label: string) => {
    fireEvent.click(screen.getAllByLabelText("More options")[0]);
    fireEvent.click(screen.getByRole("menuitem", { name: label }));
};

describe("task header reminder", () => {
    it("sets one from the menu, on a closed task too, and shows the chip", async () => {
        api.get.mockResolvedValue({ data: { reminders: [] } });
        api.post.mockResolvedValue({ data: { reminder: { taskId: 42, remindAt: IN_TWO_DAYS } } });
        renderHeader();

        openFromMenu(en.chat.messageActions.remindMe);
        // The date field starts at tomorrow 09:00.
        const field = screen.getByLabelText<HTMLInputElement>(en.chat.remindMe.customLabel);
        expect(field.value).toMatch(/T09:00$/);
        expect(screen.getByText(en.chat.remindMe.descriptionTask)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: en.chat.remindMe.setButton }));

        await waitFor(() => expect(screen.getByText(/^Reminder: /)).toBeTruthy());
        expect(api.post.mock.calls[0][0]).toBe("/task/42/reminder/");
    });

    it("opens the same dialog from the chip and removes the reminder", async () => {
        api.get.mockResolvedValue({
            data: { reminders: [{ taskId: 42, remindAt: IN_TWO_DAYS }] },
        });
        api.delete.mockResolvedValue({});
        renderHeader();

        fireEvent.click(await screen.findByRole("button", { name: /^Reminder: / }));
        fireEvent.click(screen.getByRole("button", { name: en.chat.remindMe.remove }));

        await waitFor(() => expect(screen.queryByText(/^Reminder: /)).toBeNull());
        expect(api.delete).toHaveBeenCalledWith("/task/42/reminder/");
        expect(api.get).toHaveBeenCalledTimes(1);
    });
});

describe("a fired task reminder", () => {
    const optionals = {
        kind: "task_reminder",
        reminder_id: "r-1",
        task_id: "42",
        is_milestone: false,
        preview: "PRJ-12 · Check the deploy",
        href: "/workspace/tasks/project/7/task/42",
    };

    it("is worded for a task or a milestone and links to it", () => {
        const task = reminderParts({ itemType: 9, itemOptionals: optionals }, en);
        expect(task?.headline).toBe(en.inbox.taskReminder.headline);
        expect(task?.openLabel).toBe(en.inbox.taskReminder.openTask);
        expect(task?.href).toBe(optionals.href);
        const milestone = reminderParts(
            { itemType: 9, itemOptionals: { ...optionals, is_milestone: true } },
            en
        );
        expect(milestone?.headline).toBe(en.inbox.taskReminder.headlineMilestone);
        expect(milestone?.openLabel).toBe(en.inbox.taskReminder.openMilestone);
    });

    it("shares its notification tag with the server's push", () => {
        const item = { itemType: 9, itemOptionals: optionals } as never;
        expect(reminderIntentId(item)).toBe("task_reminder:r-1");
        expect(isReminderTag("task_reminder:r-1")).toBe(true);
    });
});
