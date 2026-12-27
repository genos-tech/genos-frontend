/**
 * MIP-653: a thread can have several tasks. The header shows the pill for one, as before, and one
 * "3 tasks" button with the list for more; "Create task" stays either way.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ThreadChatPaneHeader } from "../features/chat/components/headers/ThreadChatPaneHeader";
import { UrlLinkModalProvider } from "../hooks/common/UrlLinkModalContext";

const mobile = vi.hoisted(() => ({ value: false }));
vi.mock("../hooks/common/useIsMobile", () => ({ useIsMobile: () => mobile.value }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "token" }) }));
vi.mock("../i18n", async () => {
    const { en } = await import("../i18n/locales/en");
    const real = await vi.importActual<typeof import("../i18n")>("../i18n");
    return { ...real, useTranslation: () => ({ t: en }) };
});
vi.mock("../features/chat/context/chatContextState", () => ({
    useChatContext: () => ({
        currentThreadTaskId: 1,
        usePM: { currentProject: null, setCurrentProject: vi.fn() },
    }),
}));
vi.mock("../features/threadAsk/useThreadAsk", () => ({ useThreadAsk: () => ({ open: vi.fn() }) }));
vi.mock("../features/threadAsk/ThreadAskModal", () => ({ ThreadAskModal: () => null }));
vi.mock("../services/notifications/MuteTargetButton", () => ({ MuteTargetButton: () => null }));
vi.mock("../components/ui/avatars/AvatarContext", () => ({
    useResolvedUserName: (_id: unknown, fallback: string) => fallback,
}));
vi.mock("../features/chat/components/shared/ExternalChatChip", () => ({
    ExternalChatChip: () => null,
}));

const task = (id: number, title: string, status: string) =>
    ({
        id,
        displayId: `WEB-${id}`,
        title,
        status: { status },
        project: { projectId: id * 10 },
    }) as never;
const THREE = [task(1, "Button", "WIP"), task(2, "Bucket", "Closed"), task(3, "Endpoint", "Open")];

const openModalByHref = vi.fn(() => "opened" as const);
const onReload = vi.fn();
beforeEach(() => {
    vi.clearAllMocks();
    mobile.value = false;
});
afterEach(cleanup);

const renderHeader = (tasks: never[], { hosted = false, chatType = 1 } = {}) => {
    const useCM = {
        allChats: [],
        currentThreadChat: {
            chatId: "c1",
            chatName: "Partner",
            chatType,
            dmPartnerUser: { userId: "other" },
            messages: [],
            threadId: "t1",
        },
        setCurrentThreadChat: vi.fn(),
        setIsMainChatVisible: vi.fn(),
        setIsThreadVisible: vi.fn(),
    };
    const useTM = {
        setCurrentPreviewTaskId: vi.fn(),
        setIsCreatingTask: vi.fn(),
        setIsTaskPreviewVisible: vi.fn(),
    };
    render(
        <CssVarsProvider>
            <UrlLinkModalProvider value={{ openModalByHref }}>
                <ThreadChatPaneHeader
                    hostZIndex={hosted ? 10020 : undefined}
                    myself={{ userId: "me" } as never}
                    threadTasks={tasks}
                    useCM={useCM as never}
                    useNM={{ chatPanelApi: { openOrCreate: vi.fn() } } as never}
                    useTM={useTM as never}
                    onReloadThreadTasks={onReload}
                />
            </UrlLinkModalProvider>
        </CssVarsProvider>
    );
    return { useTM };
};
const button = () => screen.getByTestId("thread-tasks-button");
const more = () => screen.getByRole("button", { name: /more options/i });

describe("the thread header with several tasks (MIP-653)", () => {
    it("shows one button with the count and what is closed, and no pill", () => {
        renderHeader(THREE);
        expect(button().textContent).toBe("3 tasks· 1 closed");
        expect(screen.queryByTestId("task-pill")).toBeNull();
    });

    it("lists every task; one opens in the task preview", () => {
        const { useTM } = renderHeader(THREE);
        fireEvent.click(button());
        expect(onReload).toHaveBeenCalledTimes(1);
        const rows = within(screen.getByRole("menu")).getAllByRole("menuitem");
        expect(rows.map((r) => r.textContent)).toEqual([
            expect.stringMatching(/WEB-1.*Button.*WIP/),
            expect.stringMatching(/WEB-2.*Bucket.*Closed/),
            expect.stringMatching(/WEB-3.*Endpoint.*Open/),
            "Create task",
        ]);
        fireEvent.click(rows[2]);
        expect(useTM.setCurrentPreviewTaskId).toHaveBeenCalledWith(3);
        expect(useTM.setIsTaskPreviewVisible).toHaveBeenCalledWith(true);
    });

    it("makes another task from the list, linked to this thread", () => {
        const { useTM } = renderHeader(THREE);
        fireEvent.click(button());
        fireEvent.click(screen.getByText("Create task"));
        expect(useTM.setIsCreatingTask).toHaveBeenCalledWith(
            expect.objectContaining({
                flag: true,
                fromThread: { chatType: 1, chatId: "c1", threadId: "t1" },
            })
        );
    });

    it("in the preview dialog a task opens in the dialog, and none can be made", () => {
        const { useTM } = renderHeader(THREE, { hosted: true });
        fireEvent.click(button());
        expect(screen.queryByText("Create task")).toBeNull();
        fireEvent.click(screen.getByText("Bucket"));
        expect(openModalByHref).toHaveBeenCalledWith("/workspace/tasks/project/20/task/2");
        expect(useTM.setIsTaskPreviewVisible).not.toHaveBeenCalled();
    });

    it("on a phone the button has the count alone, and the menu has no single Open Task", () => {
        mobile.value = true;
        renderHeader(THREE);
        expect(button().textContent).toBe("3 tasks");
        fireEvent.click(more());
        expect(screen.queryByText("Open Task")).toBeNull();
        expect(screen.getByText("Thread task")).toBeTruthy();
    });
});

describe("the thread header with one task (MIP-653)", () => {
    it.each([false, true])("looks as before, and Create task stays (phone: %s)", (phone) => {
        mobile.value = phone;
        renderHeader([THREE[0]]);
        expect(screen.queryByTestId("thread-tasks-button")).toBeNull();
        expect(screen.queryAllByTestId("task-pill")).toHaveLength(phone ? 0 : 1);
        fireEvent.click(more());
        expect(screen.queryAllByText("Open Task")).toHaveLength(phone ? 1 : 0);
        expect(screen.getByText("Thread task")).toBeTruthy();
    });

    it("the phone's Open Task opens the listed task, not the first card's", () => {
        mobile.value = true;
        const { useTM } = renderHeader([THREE[1]]);
        fireEvent.click(more());
        fireEvent.click(screen.getByText("Open Task"));
        expect(useTM.setCurrentPreviewTaskId).toHaveBeenCalledWith(2);
    });

    it("a project chat's thread is one task's own: none can be made from it", () => {
        mobile.value = true;
        renderHeader([THREE[0]], { chatType: 3 });
        fireEvent.click(more());
        expect(screen.queryByText("Thread task")).toBeNull();
    });
});
