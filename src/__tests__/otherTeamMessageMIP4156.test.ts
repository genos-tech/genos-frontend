// A message in a chat of a team that is not open names the chat and the team, and a click opens it
// there (MIP-4156).

import { renderHook, waitFor } from "@testing-library/react";
import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    rememberTeamList,
    resetTeamListCacheForTests,
} from "../features/admin/services/teamListCache";
import { handleV3Activity } from "../features/chat/services/handleV3Activity";
import { forgetTeamChats } from "../features/chat/services/readTeamChat";
import type { ChatManagementState } from "../hooks/chats/useChatManagement";
import {
    cleanupWebSocketHandlers,
    setupWebSocketHandlers,
} from "../hooks/common/handlers/websocket-handlers";
import { useOtherTeamActivity } from "../hooks/common/useOtherTeamActivity";
import { useOtherTeams } from "../hooks/common/useOtherTeams";
import type { TeamManagementState } from "../hooks/common/useTeamManagement";
import { channelService } from "../services/channel/channelService";
import { resetCardReceiptsForTests } from "../services/notifications/cardReceipts";
import { NotificationManager } from "../services/notifications/notificationManager";
import type { NotificationIntent } from "../services/notifications/types";
import type { Team, UserProps } from "../types/admin";

const get = vi.hoisted(() => vi.fn());
const loadMyTeams = vi.hoisted(() => vi.fn());
const waiting = vi.hoisted(() => [] as (() => void)[]);
vi.mock("../services/api", async (original) => ({
    ...(await original<object>()),
    authApi: () => ({ get }),
    whenApiAnswers: (run: () => void) => waiting.push(run),
}));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam: async () => ({}) }));
vi.mock("../features/admin/services/loadMyTeams", async (original) => ({
    ...(await original<object>()),
    loadMyTeams,
}));

const HOME = { teamId: "home", teamName: "Night Bakery" } as Team;
const OTHER = { teamId: "other", teamName: "Kiosk Works" } as Team;
const myself = { userId: "me", userName: "Me", teamId: "home" } as UserProps;
const AOI = {
    userId: "aoi",
    userName: "Aoi",
    userEmail: "",
    avatarImgPath: "https://m.test/a.png",
};

const message = (over: object = {}) => ({
    id: "m-1",
    seq: 1,
    channelId: "c-1",
    channelKind: 2,
    sender: AOI,
    body: [],
    bodyText: "Lunch at noon?",
    parentId: null,
    isThreadReply: false,
    metadata: {},
    mentions: [],
    tsSent: "2027-01-04T09:00:00Z",
    ...over,
});
const channel = (over: object = {}) => ({
    data: { channel: { id: "c-1", kind: 2, title: "Design", teamId: "other", ...over } },
});

const socket = { on: vi.fn(), off: vi.fn(), connected: false } as unknown as Socket;
const mount = () => {
    const manager = new NotificationManager({ currentUserId: "me" });
    const toasts: NotificationIntent[] = [];
    manager.subscribeToasts((intent) => toasts.push(intent));
    const navigate = vi.fn();
    const chats = { allChats: [] } as unknown as ChatManagementState;
    const people = { teamMemberProfiles: {} } as TeamManagementState;
    const none = () => {};
    setupWebSocketHandlers(socket, myself, "t", null, 0, none, none, chats, people, manager);
    renderHook(() => {
        const teams = useOtherTeams({ myself, setMyself: none, accessToken: "t", navigate });
        useOtherTeamActivity({ myself, accessToken: "t", manager, teams });
    });
    return { toasts, navigate };
};
const settled = async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};
const arrives = async (over: object = {}) => {
    window.dispatchEvent(
        new CustomEvent("v3:message:created", { detail: { message: message(over) } })
    );
    await settled();
};

const listed = new Map<string, unknown>();
beforeEach(() => {
    vi.clearAllMocks();
    waiting.length = 0;
    listed.clear();
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    vi.spyOn(channelService, "getSnapshot").mockReturnValue({
        channels: listed,
        membersByChannel: new Map(),
    } as unknown as ReturnType<typeof channelService.getSnapshot>);
    resetCardReceiptsForTests();
    forgetTeamChats();
    rememberTeamList("me", [HOME, OTHER]);
    localStorage.setItem("userId", "me");
    localStorage.setItem("teamId", "home");
    get.mockResolvedValue(channel());
});
afterEach(() => {
    cleanupWebSocketHandlers(socket);
    vi.restoreAllMocks();
    resetTeamListCacheForTests();
    localStorage.clear();
});

describe("a message in a chat of another team", () => {
    it("names the team and the chat, and a click opens the chat there", async () => {
        const { toasts, navigate } = mount();
        await arrives();
        expect(toasts).toHaveLength(1);
        expect(toasts[0]).toMatchObject({
            title: "Kiosk Works • Aoi • #Design",
            body: "Lunch at noon?",
            icon: "https://m.test/a.png",
            messageId: "m-1",
            pushKey: "c-1",
        });
        toasts[0].onOpen?.();
        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace/chat/gm/c-1"));
    });

    it("opens a reply in its thread", async () => {
        const { toasts, navigate } = mount();
        await arrives({ isThreadReply: true, parentId: "m-0" });
        expect(toasts[0].title).toContain("Kiosk Works • ");
        expect(toasts[0].title).toContain("#Design");
        toasts[0].onOpen?.();
        await waitFor(() =>
            expect(navigate).toHaveBeenCalledWith("/workspace/chat/gm/c-1/thread/m-0")
        );
    });

    it("is one message, also with the row of the Activity list about it", async () => {
        const { toasts } = mount();
        const mentions = [{ mentionedUserId: "me" }];
        await arrives({ mentions });
        await handleV3Activity({
            id: "a-1",
            activityType: 3,
            recipientUserId: "me",
            teamId: "other",
            channelId: "c-1",
            channelKind: 2,
            messageId: "m-1",
            surfaceType: null,
            actor: AOI,
            message: message(),
            meta: {},
            isRead: false,
            tsCreated: "2027-01-04T09:00:00Z",
        });
        await settled();
        expect(toasts.map((t) => t.title)).toEqual(["Kiosk Works • Aoi mentioned you in #Design"]);
        expect(get).toHaveBeenCalledTimes(1);
    });

    it("is asked for again when the API answers, a few times", async () => {
        const { toasts } = mount();
        get.mockRejectedValueOnce(new Error("offline"));
        await arrives();
        expect(toasts).toEqual([]);
        waiting.splice(0).forEach((run) => run());
        await settled();
        expect(toasts.map((t) => t.title)).toEqual(["Kiosk Works • Aoi • #Design"]);

        get.mockRejectedValue(new Error("gone"));
        get.mockClear();
        await arrives({ id: "m-2", seq: 2, channelId: "c-2" });
        for (let i = 0; i < 6; i++) {
            waiting.splice(0).forEach((run) => run());
            await settled();
        }
        expect(get).toHaveBeenCalledTimes(4);
        expect(toasts).toHaveLength(1);
    });

    it("has no team in its title when the chat is a new one of the open team", async () => {
        const { toasts } = mount();
        get.mockResolvedValue(channel({ teamId: "home" }));
        await arrives();
        expect(toasts.map((t) => t.title)).toEqual(["Aoi • #Design"]);
    });

    it("shows a direct message also when the person has left its team", async () => {
        const { toasts } = mount();
        loadMyTeams.mockResolvedValue([HOME]);
        get.mockResolvedValue(channel({ kind: 1, title: "", teamId: "left" }));
        await arrives({ channelKind: 1 });
        expect(toasts.map((t) => t.title)).toEqual(["Aoi"]);
        get.mockResolvedValue(channel({ id: "c-3", teamId: "left" }));
        await arrives({ id: "m-3", seq: 3, channelId: "c-3" });
        expect(toasts).toHaveLength(1);
    });

    it("shows a direct message at once when its chat cannot be read", async () => {
        const { toasts } = mount();
        get.mockRejectedValue(new Error("offline"));
        await arrives({ channelKind: 1 });
        expect(toasts.map((t) => t.title)).toEqual(["Aoi"]);
        expect(waiting).toEqual([]);
    });

    it("of a team that only shares the chat opens in the team that is open", async () => {
        const { toasts, navigate } = mount();
        const host = { ...OTHER, teamId: "host", isGuest: true };
        loadMyTeams.mockResolvedValue([HOME, host]);
        get.mockResolvedValue(channel({ teamId: "host" }));
        await arrives();
        expect(toasts.map((t) => t.title)).toEqual(["Kiosk Works • Aoi • #Design"]);
        toasts[0].onOpen?.();
        await settled();
        expect(navigate).toHaveBeenCalledWith("/workspace/chat/gm/c-1");
        expect(localStorage.getItem("teamId")).toBe("home");
    });

    it("asks for nothing for a message that announces nothing", async () => {
        mount();
        await arrives({ sender: { ...AOI, isSystemUser: true } });
        await arrives({ sender: { ...AOI, userId: "me" } });
        expect(get).not.toHaveBeenCalled();
    });
});

it("a message of the open team comes as before, and asks for nothing", async () => {
    const { toasts } = mount();
    listed.set("c-1", { id: "c-1", title: "Bread" });
    await arrives();
    expect(toasts.map((t) => t.title)).toEqual(["Aoi • #Bread"]);
    expect(toasts[0].onOpen).toBeUndefined();
    expect(get).not.toHaveBeenCalled();
});
