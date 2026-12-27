// A mention, a comment, a reaction and the like in a team that is not open: one message that names
// the team, and a click that opens it there (MIP-4154).

import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    rememberTeamList,
    resetTeamListCacheForTests,
} from "../features/admin/services/teamListCache";
import {
    handleV3Activity,
    V3_ACTIVITY_CREATED_EVENT,
} from "../features/chat/services/handleV3Activity";
import { forgetTeamChats } from "../features/chat/services/readTeamChat";
import { useOtherTeamActivity } from "../hooks/common/useOtherTeamActivity";
import { useOtherTeams } from "../hooks/common/useOtherTeams";
import {
    hasActivity,
    pushCardShown,
    resetCardReceiptsForTests,
} from "../services/notifications/cardReceipts";
import { NotificationManager } from "../services/notifications/notificationManager";
import { pathOfIntent } from "../services/notifications/otherTeam";
import type { NotificationIntent } from "../services/notifications/types";
import type { Team, UserProps } from "../types/admin";

const get = vi.hoisted(() => vi.fn());
const loadMyTeams = vi.hoisted(() => vi.fn());
const joinTeam = vi.hoisted(() => vi.fn());
const addActivityMessage = vi.hoisted(() => vi.fn());
const waiting = vi.hoisted(() => [] as (() => void)[]);
vi.mock("../services/api", async (original) => ({
    ...(await original<object>()),
    authApi: () => ({ get }),
    whenApiAnswers: (run: () => void) => waiting.push(run),
}));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam }));
vi.mock("../features/admin/services/loadMyTeams", async (original) => ({
    ...(await original<object>()),
    loadMyTeams,
}));
vi.mock("../features/chat/components/sidebar/activity/services/addActivityMessage", () => ({
    addActivityMessage,
}));

const HOME = { teamId: "home", teamName: "Night Bakery" } as Team;
const OTHER = { teamId: "other", teamName: "Kiosk Works" } as Team;
const myself = { userId: "me", userName: "Me", teamId: "home" } as UserProps;
const AOI = {
    userId: "aoi",
    userName: "Aoi",
    userEmail: "",
    avatarImgPath: "https://m.test/aoi.png",
};

const message = (over: object = {}) => ({
    id: "m-1",
    channelId: "c-1",
    channelKind: 2,
    sender: AOI,
    bodyText: "Can you look?",
    parentId: null,
    isThreadReply: false,
    metadata: {},
    ...over,
});
/** An @mention in a group chat of the other team. */
const mention = (over: object = {}) => ({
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
    ...over,
});
/** A comment on a note. */
const noteComment = (meta: object, over: object = {}) =>
    mention({
        activityType: 1,
        channelId: null,
        channelKind: null,
        messageId: null,
        message: null,
        meta: { firstLineContent: "Nice idea", isComment: true, ...meta },
        ...over,
    });

const mount = (who: UserProps = myself) => {
    const manager = new NotificationManager({ currentUserId: "me" });
    // Off at first.
    manager.setSubCategoryEnabled("reactions", true);
    const toasts: NotificationIntent[] = [];
    manager.subscribeToasts((intent) => toasts.push(intent));
    const navigate = vi.fn();
    const setMyself = vi.fn();
    const view = renderHook(
        ({ who }: { who: UserProps }) => {
            const accessToken = "token-1";
            const teams = useOtherTeams({ myself: who, setMyself, accessToken, navigate });
            useOtherTeamActivity({ myself: who, accessToken, manager, teams });
        },
        { initialProps: { who } }
    );
    return { ...view, manager, toasts, navigate, setMyself };
};
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));
const told = async (payload: object) => {
    await handleV3Activity(payload);
    for (let i = 0; i < 4; i++) await settled();
};
const channel = (over: object = {}) => ({
    data: { channel: { id: "c-1", kind: 2, title: "Design", teamId: "other", ...over } },
});

const inUse = vi.spyOn(document, "hasFocus");

beforeEach(() => {
    vi.clearAllMocks();
    waiting.length = 0;
    inUse.mockReturnValue(true);
    resetCardReceiptsForTests();
    forgetTeamChats();
    rememberTeamList("me", [HOME, OTHER]);
    localStorage.setItem("userId", "me");
    localStorage.setItem("teamId", "home");
    joinTeam.mockResolvedValue({});
    get.mockResolvedValue(channel());
});
afterEach(() => {
    resetTeamListCacheForTests();
    localStorage.clear();
});

describe("a mention in another team", () => {
    it("shows one message that names the team and the chat, and stores nothing", async () => {
        const { toasts } = mount();
        const stored = vi.fn();
        window.addEventListener(V3_ACTIVITY_CREATED_EVENT, stored);
        await told(mention());
        window.removeEventListener(V3_ACTIVITY_CREATED_EVENT, stored);
        expect(toasts).toHaveLength(1);
        expect(toasts[0]).toMatchObject({
            id: "activity:mention_chat:a-1",
            category: "mention_chat",
            title: "Kiosk Works • Aoi mentioned you in #Design",
            body: "Can you look?",
        });
        expect(toasts[0].icon).toBe("https://m.test/aoi.png");
        expect(addActivityMessage).not.toHaveBeenCalled();
        expect(stored).not.toHaveBeenCalled();
    });

    it("changes to that team on a click, then opens the chat", async () => {
        const { toasts, navigate, setMyself } = mount();
        await told(mention());
        toasts[0].onOpen?.();
        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace/chat/gm/c-1"));
        expect(setMyself).toHaveBeenCalledWith(expect.objectContaining({ teamId: "other" }));
    });

    it("asks for a chat's name once", async () => {
        const { toasts } = mount();
        await told(mention());
        await told(mention({ id: "a-2" }));
        expect(toasts).toHaveLength(2);
        expect(get).toHaveBeenCalledTimes(1);
        expect(get.mock.calls[0][0]).toMatch(/\/api\/v3\/channels\/c-1\/$/);
    });

    it("is told without the chat's name when that cannot be read", async () => {
        const { toasts } = mount();
        get.mockRejectedValue(new Error("offline"));
        await told(mention());
        expect(toasts[0].title).toBe("Kiosk Works • Aoi mentioned you in Group");
        // And asked again the next time.
        get.mockResolvedValue(channel());
        await told(mention({ id: "a-2" }));
        expect(toasts[1].title).toBe("Kiosk Works • Aoi mentioned you in #Design");
    });

    it("waits for the API when the teams cannot be read, and gives up after a few times", async () => {
        const { toasts } = mount();
        resetTeamListCacheForTests();
        loadMyTeams.mockResolvedValue(undefined);
        await told(mention());
        for (let i = 0; i < 6; i++) {
            waiting.splice(0).forEach((run) => run());
            await settled();
        }
        expect(loadMyTeams).toHaveBeenCalledTimes(4);
        expect(toasts).toEqual([]);

        await told(mention({ id: "a-2" }));
        loadMyTeams.mockResolvedValue([HOME, OTHER]);
        waiting.splice(0).forEach((run) => run());
        await waitFor(() => expect(toasts.map((t) => t.pushKey)).toEqual(["a-2"]));
    });

    it("is not told again when a push showed its card while the server did not answer", async () => {
        const { toasts } = mount();
        resetTeamListCacheForTests();
        loadMyTeams.mockResolvedValueOnce(undefined).mockResolvedValue([HOME, OTHER]);
        await told(mention());
        pushCardShown("mention_chat:a-1");
        await settled();
        // Long after the card: its tag alone counts for ten seconds only.
        const now = Date.now();
        const clock = vi.spyOn(Date, "now").mockReturnValue(now + 60_000);
        waiting.splice(0).forEach((run) => run());
        for (let i = 0; i < 4; i++) await settled();
        clock.mockRestore();
        expect(loadMyTeams).toHaveBeenCalledTimes(1);
        expect(toasts).toEqual([]);
    });

    it("of a team that only shares with the person opens in the team that is open", async () => {
        const { toasts, navigate, setMyself } = mount();
        loadMyTeams.mockResolvedValue([HOME, { ...OTHER, teamId: "host", isGuest: true }]);
        await told(mention({ teamId: "host" }));
        expect(toasts.map((t) => t.title)).toEqual(["Kiosk Works • Aoi mentioned you in #Design"]);
        toasts[0].onOpen?.();
        await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
        expect(joinTeam).not.toHaveBeenCalled();
        expect(setMyself).not.toHaveBeenCalled();
    });

    it("shows nothing for a team the person is not on", async () => {
        const { toasts } = mount();
        loadMyTeams.mockResolvedValue([HOME]);
        await told(mention({ teamId: "stranger" }));
        expect(toasts).toEqual([]);
    });

    it("follows the person's choices: a switch, a muted chat", async () => {
        const { toasts, manager } = mount();
        manager.setSubCategoryEnabled("mention_chat", false);
        await told(mention());
        manager.setSubCategoryEnabled("mention_chat", true);
        manager.mute(2, "c-1");
        await told(mention({ id: "a-2" }));
        expect(toasts).toEqual([]);
    });

    it("has no team in its title when the person has gone there meanwhile", async () => {
        const { toasts, rerender } = mount();
        get.mockImplementation(async () => {
            rerender({ who: { ...myself, teamId: "other" } });
            return channel();
        });
        await told(mention());
        expect(toasts[0].title).toBe("Aoi mentioned you in #Design");
        expect(pathOfIntent(toasts[0])).toBe("/workspace/chat/gm/c-1");
    });
});

describe("other news of another team", () => {
    const opens = async (payload: object) => {
        const { toasts, navigate, unmount } = mount();
        await told(payload);
        expect(toasts).toHaveLength(1);
        toasts[0].onOpen?.();
        await waitFor(() => expect(navigate).toHaveBeenCalled());
        unmount();
        localStorage.setItem("teamId", "home");
        return [toasts[0].title, navigate.mock.calls[0][0]];
    };

    it("a comment on a task opens the task at the comment", async () => {
        get.mockResolvedValue(channel({ kind: 3, title: "Website", projectId: 5 }));
        const reply = message({
            isThreadReply: true,
            parentId: "m-0",
            taskId: 7,
            metadata: { taskCommentId: 3 },
        });
        expect(await opens(mention({ activityType: 1, channelKind: 3, message: reply }))).toEqual([
            "Kiosk Works • Aoi commented on a task",
            "/workspace/tasks/project/5/task/7/comment/3",
        ]);
    });

    it("a reaction names who reacted", async () => {
        const mine = message({ sender: { userId: "me", userName: "Me", userEmail: "" } });
        expect(
            await opens(mention({ activityType: 2, message: mine, meta: { emoji: "👍" } }))
        ).toEqual(["Kiosk Works • Aoi reacted 👍", "/workspace/chat/gm/c-1"]);
    });

    it.each([
        ["my note", 6, {}, "/workspace/notes/my/9"],
        [
            "a task's note",
            7,
            { projectId: 5, taskId: 7 },
            "/workspace/notes/task/project/5/task/7/note/9",
        ],
        [
            "a chat's note",
            8,
            { chatType: 2, chatId: "c-1", threadId: "m-0" },
            "/workspace/notes/chat/gm/c-1/thread/m-0/note/9",
        ],
        ["a note that cannot be named", 7, {}, "/workspace/notes"],
    ])("a comment on %s opens that note", async (_name, surfaceType, meta, path) => {
        expect(await opens(noteComment({ noteId: 9, ...meta }, { surfaceType }))).toEqual([
            "Kiosk Works • Aoi left a comment",
            path,
        ]);
        expect(get).not.toHaveBeenCalled();
    });

    it("what the person's own AI app did", async () => {
        const url = "/workspace/tasks/project/5/task/7";
        const meta = {
            aiApp: true,
            app: "Claude Code",
            appFamily: "claude",
            verb: "commented",
            kind: "task",
            count: 1,
            items: [{ kind: "task", id: 7, displayId: "WEB-7", title: "Fix the login", url }],
            url,
        };
        const own = noteComment(
            {},
            { activityType: 6, surfaceType: 10, meta, actor: { ...myself } }
        );
        expect(await opens(own)).toEqual(["Kiosk Works • Claude commented on WEB-7", url]);
    });
});

describe("no message, and no request, for", () => {
    it.each([
        ["what the person wrote", { message: message({ sender: { ...AOI, userId: "me" } }) }],
        ["a plain message of a chat, which has its own", { activityType: 1 }],
    ])("%s", async (_name, over) => {
        const { toasts } = mount();
        await told(mention(over));
        expect(toasts).toEqual([]);
        expect(get).not.toHaveBeenCalled();
    });

    it("a reply, but the page knows that it is for this person", async () => {
        const { toasts } = mount();
        const reply = message({ isThreadReply: true, parentId: "m-0" });
        await told(mention({ activityType: 1, message: reply }));
        expect(toasts).toEqual([]);
        expect(hasActivity("m-1")).toBe(true);
    });
});
