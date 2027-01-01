// A huddle started by somebody who is only in another team names that person: the open team's list
// does not have them, so the name comes with the read of the chat (MIP-4256).

import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import { forgetEveryone } from "../components/ui/avatars/userDirectory";
import {
    rememberTeamList,
    resetTeamListCacheForTests,
} from "../features/admin/services/teamListCache";
import { forgetTeamChats } from "../features/chat/services/readTeamChat";
import { HuddleRings } from "../features/huddle/HuddleRings";
import { offerHuddle, resetRings } from "../features/huddle/ringing";
import { useOtherTeamActivity } from "../hooks/common/useOtherTeamActivity";
import { useOtherTeams } from "../hooks/common/useOtherTeams";
import { NotificationManager } from "../services/notifications/notificationManager";
import { NotificationsContext } from "../services/notifications/notificationsContextState";
import type { NotificationIntent } from "../services/notifications/types";
import type { Team, UserProps } from "../types/admin";

const get = vi.hoisted(() => vi.fn());
vi.mock("../services/api", async (original) => ({
    ...(await original<object>()),
    authApi: () => ({ get }),
}));

const HOME = { teamId: "home", teamName: "Night Bakery" } as Team;
const OTHER = { teamId: "other", teamName: "Kiosk Works" } as Team;
const myself = { userId: "me", userName: "Me", teamId: "home" } as UserProps;

beforeEach(() => {
    resetRings();
    forgetTeamChats();
    forgetEveryone();
    resetTeamListCacheForTests();
    rememberTeamList("me", [HOME, OTHER]);
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    get.mockResolvedValue({
        data: {
            channel: { id: "c-1", kind: 2, title: "Design", teamId: "other" },
            members: [{ userId: "aoi", user: { userId: "aoi", userName: "Aoi" } }],
        },
    });
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("a huddle started by somebody who is only in another team", () => {
    it("names them, not Someone", async () => {
        const manager = new NotificationManager({ currentUserId: "me" });
        const toasts: NotificationIntent[] = [];
        manager.subscribeToasts((intent) => toasts.push(intent));
        renderHook(() => {
            const teams = useOtherTeams({
                myself,
                setMyself: () => {},
                accessToken: "t",
                navigate: vi.fn(),
            });
            useOtherTeamActivity({ myself, accessToken: "t", manager, teams });
        });
        // The open team's people: the caller is not one of them.
        const people = { myself, teamMemberProfiles: {} };
        render(
            <CssVarsProvider>
                <NotificationsContext.Provider value={{ manager } as never}>
                    <AvatarContextProvider value={people as never}>
                        <HuddleRings accessToken="t" />
                    </AvatarContextProvider>
                </NotificationsContext.Provider>
            </CssVarsProvider>
        );
        act(() =>
            offerHuddle(
                {
                    huddleId: "h-1",
                    channelId: "c-1",
                    channelKind: 2,
                    participants: [{ id: "p-aoi", userId: "aoi" }],
                },
                "me",
                0,
                true
            )
        );
        await waitFor(() => expect(toasts).toHaveLength(1));
        expect(toasts[0]).toMatchObject({
            title: "Kiosk Works • Aoi started a huddle",
            body: "Design",
        });
    });
});
