/**
 * MIP-3923: a task a person closed says who closed it in the activity feed, with their picture.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import { forgetEveryone } from "../components/ui/avatars/userDirectory";
import { v3ActivityToLegacy } from "../features/chat/adapters/v3ActivityToLegacy";
import { ActivityHeader } from "../features/chat/components/sidebar/activity/ActivityHeader";
import { hasButtonAvatar } from "../features/chat/components/sidebar/activity/hasButtonAvatar";
import { getMessages } from "../i18n";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "tok" }) }));
vi.mock("../features/admin/components/modals/userProfileDialog", () => ({
    UserProfile: () => null,
}));

afterEach(() => {
    cleanup();
    forgetEveryone();
});

const myself = { userId: "me", userName: "Me" } as never;
const ada = {
    userId: "u9",
    userName: "Ada",
    userEmail: "ada@test",
    avatarImgPath: "https://media.test/ada.png",
};

const row = (actor: unknown, meta: Record<string, unknown> = { taskClosed: true }) =>
    v3ActivityToLegacy(
        {
            id: "act-1",
            activityType: 1,
            surfaceType: 5,
            recipientUserId: "me",
            teamId: "t1",
            channelId: null,
            channelKind: null,
            messageId: null,
            actor,
            message: null,
            meta: { projectId: 1, taskId: 3, firstLineContent: "Fix it", ...meta },
            isRead: false,
            tsCreated: "2026-12-25T10:00:00Z",
        } as never,
        myself
    );

const header = (
    activity: ReturnType<typeof row>,
    roster: Record<string, unknown> = {},
    onRowClick = vi.fn()
) =>
    render(
        <CssVarsProvider>
            <AvatarContextProvider
                value={{
                    myself,
                    setMyself: vi.fn(),
                    teamMemberProfiles: roster as never,
                    setTeamMemberProfiles: vi.fn(),
                    socket: null,
                    useCM: { allChats: [] } as never,
                    useUISM: {} as never,
                }}
            >
                <div onClick={onRowClick}>
                    <ActivityHeader
                        activity={activity}
                        chatTypeLookup={{ 5: "Task" }}
                        isYou={false}
                        myself={myself}
                        setMyself={vi.fn()}
                        socket={null}
                        useCM={{ allChats: [] } as never}
                        useTEM={{ teamMemberProfiles: roster } as never}
                        useUISM={{} as never}
                    />
                </div>
            </AvatarContextProvider>
        </CssVarsProvider>
    );

const picture = () => document.querySelector("img")?.getAttribute("src") ?? "";

describe("a task a person closed, in the activity feed", () => {
    it("shows the person's name and picture", () => {
        const activity = row(ada);
        header(activity, { u9: { ...ada } });

        expect(screen.getByText("Ada")).toBeInTheDocument();
        expect(picture()).toContain("ada.png");
        expect(hasButtonAvatar(activity)).toBe(true);
    });

    it("follows a rename", () => {
        header(row(ada), { u9: { ...ada, userName: "Ada L" } });

        expect(screen.getByText("Ada L")).toBeInTheDocument();
    });

    it("names and pictures a person who is not on the team's roster", () => {
        header(row(ada));

        expect(screen.getByText("Ada")).toBeInTheDocument();
        expect(picture()).toContain("ada.png");
    });

    it("reads as a deleted user for a deleted account", () => {
        header(row({ userId: "u9", userName: "Deleted user", userEmail: "u9@deleted.invalid" }));

        expect(
            screen.getByText(getMessages().tasks.messageTemplate.deletedUser)
        ).toBeInTheDocument();
    });

    it("opens the profile from the picture without opening the row", () => {
        const onRowClick = vi.fn();
        header(row(ada), { u9: { ...ada } }, onRowClick);

        fireEvent.click(screen.getByRole("button", { name: "Ada" }));

        expect(onRowClick).not.toHaveBeenCalled();
    });

    it("names nobody on another task-body row", () => {
        header(row(ada, { isComment: true }), { u9: { ...ada } });

        expect(screen.queryByText("Ada")).toBeNull();
    });
});
