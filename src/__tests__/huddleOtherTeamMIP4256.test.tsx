// A huddle that starts in a group chat of a team that is not open names the chat and the team, and
// a click opens it there (MIP-4256).

import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AvatarContextProvider } from "../components/ui/avatars/AvatarContext";
import {
    rememberTeamList,
    resetTeamListCacheForTests,
} from "../features/admin/services/teamListCache";
import { forgetTeamChats } from "../features/chat/services/readTeamChat";
import { HuddleRings } from "../features/huddle/HuddleRings";
import { setHuddleSession } from "../features/huddle/liveHuddles";
import { offerHuddle, offerRing, resetRings } from "../features/huddle/ringing";
import { useOtherTeamActivity } from "../hooks/common/useOtherTeamActivity";
import { useOtherTeams } from "../hooks/common/useOtherTeams";
import { NotificationManager } from "../services/notifications/notificationManager";
import { NotificationsContext } from "../services/notifications/notificationsContextState";
import type { NotificationIntent } from "../services/notifications/types";
import type { Team, UserProps } from "../types/admin";

const get = vi.hoisted(() => vi.fn());
const loadMyTeams = vi.hoisted(() => vi.fn());
vi.mock("../services/api", async (original) => ({
    ...(await original<object>()),
    authApi: () => ({ get }),
}));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam: async () => ({}) }));
vi.mock("../features/admin/services/loadMyTeams", async (original) => ({
    ...(await original<object>()),
    loadMyTeams,
}));

const HOME = { teamId: "home", teamName: "Night Bakery" } as Team;
const OTHER = { teamId: "other", teamName: "Kiosk Works" } as Team;
const myself = { userId: "me", userName: "Me", teamId: "home" } as UserProps;

/** The page, told of a huddle in a group chat that it does not list: started, or ringing me. */
const heard = async (rings = false) => {
    const manager = new NotificationManager({ currentUserId: "me" });
    const toasts: NotificationIntent[] = [];
    manager.subscribeToasts((intent) => toasts.push(intent));
    const navigate = vi.fn();
    renderHook(() => {
        const teams = useOtherTeams({ myself, setMyself: () => {}, accessToken: "t", navigate });
        useOtherTeamActivity({ myself, accessToken: "t", manager, teams });
    });
    const people = {
        myself,
        teamMemberProfiles: { aoi: { userId: "aoi", userName: "Aoi" } },
    };
    render(
        <CssVarsProvider>
            <NotificationsContext.Provider value={{ manager } as never}>
                <AvatarContextProvider value={people as never}>
                    <HuddleRings accessToken="t" />
                </AvatarContextProvider>
            </NotificationsContext.Provider>
        </CssVarsProvider>
    );
    if (!rings)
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
    if (rings) {
        act(() =>
            offerRing(
                {
                    huddleId: "h-1",
                    channelId: "c-1",
                    channelKind: 2,
                    participants: [{ id: "p-aoi", userId: "aoi" }],
                } as never,
                { ringId: "r-1", callerId: "aoi", ageSeconds: 0, quiet: false } as never,
                "me"
            )
        );
    }
    return { toasts, navigate };
};

beforeEach(() => {
    resetRings();
    forgetTeamChats();
    resetTeamListCacheForTests();
    rememberTeamList("me", [HOME, OTHER]);
    localStorage.setItem("teamId", "home");
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    get.mockResolvedValue({
        data: { channel: { id: "c-1", kind: 2, title: "Design", teamId: "other" } },
    });
    loadMyTeams.mockResolvedValue([HOME, OTHER]);
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
});

describe("a huddle in a group chat of another team", () => {
    it("names the chat and the team, and a click opens the chat there", async () => {
        const { toasts, navigate } = await heard();
        await waitFor(() => expect(toasts).toHaveLength(1));
        expect(toasts[0]).toMatchObject({
            category: "huddle_start",
            title: "Kiosk Works • Aoi started a huddle",
            body: "Design",
        });
        await act(async () => toasts[0].onOpen?.());
        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace/chat/gm/c-1"));
        expect(localStorage.getItem("teamId")).toBe("other");
    });

    it("names no team for a chat of the open one that is not listed yet", async () => {
        get.mockResolvedValue({
            data: { channel: { id: "c-1", kind: 2, title: "Design", teamId: "home" } },
        });
        const { toasts } = await heard();
        await waitFor(() => expect(toasts).toHaveLength(1));
        expect(toasts[0]).toMatchObject({ title: "Aoi started a huddle", body: "Design" });
        expect(toasts[0].onOpen).toBeUndefined();
    });
});

describe("a ring into a group of another team (MIP-4281)", () => {
    const ring = async () => {
        setHuddleSession({ accessToken: "t", userId: "me" } as never);
        vi.spyOn(document, "hasFocus").mockReturnValue(false);
        return heard(true);
    };

    it("the card and the computer's notice name the group and the team", async () => {
        const { toasts, navigate } = await ring();
        const card = () => document.querySelector('[data-testid="huddle-ring-ringing"]');
        await waitFor(() => expect(card()?.textContent).toContain("is calling you into Design"));
        expect(card()?.textContent).toContain("Kiosk Works");
        await waitFor(() => expect(toasts).toHaveLength(1));
        expect(toasts[0]).toMatchObject({
            category: "huddle_ring",
            title: "Kiosk Works • Aoi is calling you",
            body: "Design",
        });
        await act(async () => toasts[0].onOpen?.());
        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace/chat/gm/c-1"));
        expect(localStorage.getItem("teamId")).toBe("other");
    });

    it("a ring of the open team has no team line and is told once, as before", async () => {
        get.mockResolvedValue({
            data: { channel: { id: "c-1", kind: 2, title: "Design", teamId: "home" } },
        });
        const { toasts } = await ring();
        await waitFor(() => expect(toasts).toHaveLength(1));
        // As before: a chat the page does not list yet has no name on the card.
        expect(toasts[0]).toMatchObject({ title: "Aoi is calling you", body: "" });
        expect(document.body.textContent).not.toContain("Night Bakery");
        expect(document.body.textContent).not.toContain("Kiosk Works");
    });
});
