/**
 * MIP-3194: on a phone, tapping the project name in Tasks opens the project profile, the same
 * dialog the desktop header's avatar opens.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileTaskHome } from "../features/tasks/MobileTaskHome";
import { fmt } from "../i18n";
import { enFull as en } from "../i18n/locales/en/full";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/tasks/MobileTaskList", () => ({ MobileTaskList: () => null }));
vi.mock("../features/tasks/components/header/TaskSearchBar", () => ({
    TaskSearchBar: () => null,
}));
vi.mock("../features/tasks/components/sidebar/TaskSidebarMain", () => ({
    TaskSidebar: () => null,
}));
vi.mock("../features/admin/components/modals/ProjectProfileDialogs", () => ({
    ProjectProfileDialogs: (props: {
        open: boolean;
        setOpen: (open: boolean) => void;
        pmChat: { chatId: string };
    }) =>
        props.open ? (
            <button data-testid="project-profile" onClick={() => props.setOpen(false)}>
                {props.pmChat.chatId}
            </button>
        ) : null,
}));

const chats = [
    // A group chat and another project's chat must not be picked.
    { chatId: "gm", chatType: 2, project: { projectId: 7 } },
    { chatId: "pm-8", chatType: 3, project: { projectId: 8 } },
    { chatId: "pm-7", chatType: 3, project: { projectId: 7 } },
];

const screenAt = (projectId: number, isActiveRoute = true, allChats = chats) => (
    <MemoryRouter initialEntries={["/workspace/tasks/project/7"]}>
        <CssVarsProvider>
            <MobileTaskHome
                isActiveRoute={isActiveRoute}
                myself={{ userId: "viewer", teamId: "t1" } as never}
                setMyself={vi.fn()}
                setOpenJoinProject={vi.fn()}
                socket={null}
                useCM={{ allChats } as never}
                useNM={{ tabItems: [], selectedTabIndex: 0 } as never}
                useSM={{} as never}
                useTEM={{} as never}
                useUISM={{} as never}
                usePM={
                    {
                        currentProject: { projectId, projectName: `P${projectId}` },
                        teamProjects: [],
                    } as never
                }
                useTM={
                    {
                        taskFieldRules: null,
                        isCreatingTask: { flag: false },
                        setIsCreatingTask: vi.fn(),
                    } as never
                }
                onCloseTaskHome={vi.fn()}
            />
        </CssVarsProvider>
    </MemoryRouter>
);

const nameButton = (name: string) =>
    screen.queryByRole("button", { name: fmt(en.chat.avatarButtons.projectProfile, { name }) });
const profile = () => screen.queryByTestId("project-profile");

describe("phone Tasks header: the project name opens the project profile (MIP-3194)", () => {
    afterEach(cleanup);

    it("is a button with the desktop label that opens and closes this project's profile", () => {
        render(screenAt(7));
        expect(profile()).toBeNull();
        const button = nameButton("P7")!;
        expect(button.tagName).toBe("BUTTON");
        expect(button.getAttribute("aria-haspopup")).toBe("dialog");
        expect(button.textContent).toBe("P7");
        fireEvent.click(button);
        expect(profile()!.textContent).toBe("pm-7");
        fireEvent.click(profile()!);
        expect(profile()).toBeNull();
    });

    it("stays plain text when the project has no chat to open the profile from", () => {
        render(screenAt(7, true, []));
        expect(nameButton("P7")).toBeNull();
        expect(screen.getByText("P7")).toBeTruthy();
    });

    it.each([
        ["the screen moves to another project", 8, true],
        ["another home takes the screen", 7, false],
    ])("closes the profile for good when %s", (_, projectId, isActiveRoute) => {
        const view = render(screenAt(7));
        fireEvent.click(nameButton("P7")!);
        view.rerender(screenAt(projectId, isActiveRoute));
        expect(profile()).toBeNull();
        view.rerender(screenAt(7));
        expect(profile()).toBeNull();
    });
});
