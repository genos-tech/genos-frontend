// A new Inbox item of a team that is not open: one message that names the team, and a click that
// opens it there (MIP-4139).

import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    cachedTeamList,
    rememberTeamList,
    resetTeamListCacheForTests,
} from "../features/admin/services/teamListCache";
import {
    INBOX_RESYNC_EVENT,
    requestInboxResync,
    tellTeamInboxChanged,
} from "../features/inbox/inboxResyncEvent";
import { setupWebSocketHandlers } from "../hooks/common/handlers/websocket-handlers";
import { useOtherTeams } from "../hooks/common/useOtherTeams";
import { useOtherTeamInbox } from "../hooks/inbox/useOtherTeamInbox";
import { pushCardShown, resetCardReceiptsForTests } from "../services/notifications/cardReceipts";
import { intentDestination } from "../services/notifications/intentDestination";
import { NotificationManager } from "../services/notifications/notificationManager";
import type { NotificationIntent } from "../services/notifications/types";
import type { Team, UserProps } from "../types/admin";
import type { InboxItemProps } from "../types/common";

const loadInbox = vi.hoisted(() => vi.fn());
const loadMyTeams = vi.hoisted(() => vi.fn());
const joinTeam = vi.hoisted(() => vi.fn());
vi.mock("../features/inbox/services/loadInbox", () => ({ loadInbox }));
vi.mock("../features/admin/services/joinTeam", () => ({ joinTeam }));
vi.mock("../features/admin/services/loadMyTeams", async (original) => ({
    ...(await original<object>()),
    loadMyTeams,
}));

const HOME = { teamId: "home", teamName: "Night Bakery" } as Team;
const OTHER = { teamId: "other", teamName: "Kiosk Works" } as Team;
const myself = { userId: "me", userName: "Me", teamId: "home" } as UserProps;

const row = (itemId: number, over: Partial<InboxItemProps> = {}): InboxItemProps => ({
    itemId,
    itemBody: { title: "Ready to merge: web #482", text: "All checks passed." } as never,
    itemType: 0,
    isRead: false,
    requestStatus: "pending",
    // After the page was opened.
    tsSent: new Date(Date.now() + 1000).toISOString(),
    itemOptionals: { kind: "pr_ready" },
    ...over,
});
const answer = (...items: object[]) => ({ serverTime: new Date().toISOString(), items });
const at = (secondsFromNow: number) => new Date(Date.now() + secondsFromNow * 1000).toISOString();
const reminder = (id: number, due = at(0)) =>
    row(id, {
        itemType: 9,
        itemOptionals: {
            kind: "todo_reminder",
            reminder_id: `r-${id}`,
            preview: "Call the printer",
            href: "/workspace/todo/2027-01-04/item/6",
            remind_at: due,
        },
    });
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const mount = (who: UserProps = myself) => {
    const manager = new NotificationManager({ currentUserId: "me" });
    const toasts: NotificationIntent[] = [];
    manager.subscribeToasts((intent) => toasts.push(intent));
    const navigate = vi.fn();
    const setMyself = vi.fn();
    const view = renderHook(
        (props: { who: UserProps }) => {
            const [myself, accessToken] = [props.who, "token-1"];
            const teams = useOtherTeams({ myself, setMyself, accessToken, navigate });
            useOtherTeamInbox({ myself, accessToken, manager, teams });
        },
        { initialProps: { who } }
    );
    return { ...view, toasts, navigate, setMyself };
};

/** The server says that the Inbox of this team changed; wait until it was read. */
const changed = async (teamId = "other") => {
    const before = loadInbox.mock.calls.length;
    tellTeamInboxChanged(teamId);
    await waitFor(() => expect(loadInbox.mock.calls.length).toBeGreaterThan(before));
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const inUse = vi.spyOn(document, "hasFocus");

beforeEach(() => {
    vi.clearAllMocks();
    inUse.mockReturnValue(true);
    resetCardReceiptsForTests();
    rememberTeamList("me", [HOME, OTHER]);
    localStorage.setItem("teamId", "home");
    joinTeam.mockResolvedValue({});
});
afterEach(() => {
    resetTeamListCacheForTests();
    localStorage.clear();
    window.history.replaceState({}, "", "/");
});

describe("an Inbox item of another team", () => {
    it("shows one message that names the team, and asks only for the last minutes", async () => {
        const { toasts } = mount();
        loadInbox.mockResolvedValue(answer(row(9)));
        await changed();
        expect(toasts).toHaveLength(1);
        expect(toasts[0]).toMatchObject({
            id: "inbox:9",
            category: "inbox",
            title: "Kiosk Works • Ready to merge: web #482",
            body: "All checks passed.",
        });
        const [teamId, userId, token, since] = loadInbox.mock.calls[0];
        expect([teamId, userId, token]).toEqual(["other", "me", "token-1"]);
        expect(Date.now() - Date.parse(since)).toBeLessThan(6 * 60_000);
    });

    it("opens it in that team on a click", async () => {
        const { toasts, navigate, setMyself } = mount();
        loadInbox.mockResolvedValue(answer(row(9, { itemType: 1, itemBody: [] })));
        await changed();
        const to = intentDestination(toasts[0]);
        expect(to.kind).toBe("callback");
        if (to.kind === "callback") to.open();
        await waitFor(() => expect(navigate).toHaveBeenCalledWith("/workspace/inbox/requests/9"));
        expect(setMyself).toHaveBeenCalledWith(expect.objectContaining({ teamId: "other" }));
        expect(setMyself.mock.invocationCallOrder[0]).toBeLessThan(
            navigate.mock.invocationCallOrder[0]
        );
    });

    it("stays where the person is when they are no longer on that team", async () => {
        const { toasts, navigate, setMyself } = mount();
        loadInbox.mockResolvedValue(answer(row(9)));
        await changed();
        joinTeam.mockResolvedValue({ refused: true });
        toasts[0].onOpen?.();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(joinTeam).toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
        expect(setMyself).not.toHaveBeenCalled();
    });

    it("only opens the page when the person has gone to that team meanwhile", async () => {
        const { toasts, navigate, setMyself, rerender } = mount();
        loadInbox.mockResolvedValue(answer(row(9)));
        await changed();
        rerender({ who: { ...myself, teamId: "other" } });
        toasts[0].onOpen?.();
        expect(navigate).toHaveBeenCalledWith("/workspace/inbox/activities/9");
        expect(setMyself).not.toHaveBeenCalled();
    });

    it("is not repeated when the row changes again", async () => {
        const { toasts } = mount();
        loadInbox.mockResolvedValue(answer(row(9)));
        await changed();
        loadInbox.mockResolvedValue(answer(row(9), row(10)));
        await changed();
        expect(toasts.map((t) => t.id)).toEqual(["inbox:9", "inbox:10"]);
    });

    it("is quiet for what is read, old, deleted or a repeat's notice", async () => {
        const { toasts } = mount();
        const old = new Date(Date.now() - 6 * 60_000).toISOString();
        loadInbox.mockResolvedValue(
            answer(
                row(1, { isRead: true }),
                row(2, { tsSent: old }),
                { ...row(3), isDeleted: true },
                row(4, { itemOptionals: { kind: "task_repeat" } }),
                { ...reminder(5), isRead: true },
                reminder(6, at(-31 * 60))
            )
        );
        await changed();
        expect(toasts).toEqual([]);
    });

    it("shows a reminder of that team, and a click opens it there (MIP-4154)", async () => {
        const { toasts, navigate } = mount();
        loadInbox.mockResolvedValue(answer(reminder(5)));
        await changed();
        expect(toasts).toHaveLength(1);
        expect(toasts[0]).toMatchObject({
            id: "todo_reminder:r-5",
            category: "todo_reminder",
            title: "Kiosk Works • Reminder about your to-do",
            body: "Call the printer",
        });
        toasts[0].onOpen?.();
        await waitFor(() =>
            expect(navigate).toHaveBeenCalledWith("/workspace/todo/2027-01-04/item/6")
        );
    });

    it("looks in the other teams when it took over a reminder's push, and tells it once", async () => {
        const { toasts } = mount();
        loadInbox.mockResolvedValue(answer(reminder(5)));
        void requestInboxResync("push");
        await waitFor(() => expect(toasts).toHaveLength(1));
        expect(loadInbox.mock.calls.map(([teamId]) => teamId)).toEqual(["other"]);
        await changed();
        expect(toasts).toHaveLength(1);
        // A card was shown for this one.
        loadInbox.mockClear();
        void requestInboxResync("push", "todo_reminder:r-6");
        await settled();
        expect(loadInbox).not.toHaveBeenCalled();
        pushCardShown("todo_reminder:r-6");
        loadInbox.mockResolvedValue(answer(reminder(6)));
        await changed();
        expect(toasts).toHaveLength(1);
    });

    it("tells a reminder whose push came late, also when the teams could not be read", async () => {
        const { toasts } = mount();
        resetTeamListCacheForTests();
        loadMyTeams.mockResolvedValueOnce(undefined).mockResolvedValue([HOME, OTHER]);
        // Filed twelve minutes ago, before Genos was opened; the other one was told then.
        const late = (id: number) => ({ ...reminder(id, at(-720)), tsSent: at(-720) });
        loadInbox.mockResolvedValue(answer(late(5), late(6)));
        void requestInboxResync("push", undefined, "todo_reminder:r-5");
        await settled();
        expect(loadInbox).not.toHaveBeenCalled();
        window.dispatchEvent(new Event("online"));
        await waitFor(() => expect(toasts.map((t) => t.id)).toEqual(["todo_reminder:r-5"]));
        const minutes = (Date.now() - Date.parse(loadInbox.mock.calls[0][3])) / 60_000;
        expect(Math.round(minutes)).toBe(30);
    });

    it("is quiet for what came before Genos was opened", async () => {
        const { toasts } = mount();
        loadInbox.mockResolvedValue(answer(row(8, { tsSent: at(-120) }), row(9)));
        await changed();
        expect(toasts.map((t) => t.id)).toEqual(["inbox:9"]);
    });

    it("measures that by the server's clock when this computer's is a minute fast", async () => {
        const { toasts } = mount();
        const items = [row(8, { tsSent: at(-61) }), row(9, { tsSent: at(-59) })];
        // Read when asked, as above: a delay before that is no difference between the clocks.
        loadInbox.mockImplementation(async () => ({ serverTime: at(-60), items }));
        await changed();
        expect(toasts.map((t) => t.id)).toEqual(["inbox:9"]);
    });

    it("is not repeated after the person leaves the team that showed it", async () => {
        const { toasts, rerender } = mount();
        // After Genos was opened and before the team was told, each by the clock.
        await new Promise((resolve) => setTimeout(resolve, 5));
        const told = row(8, { tsSent: at(0) });
        await new Promise((resolve) => setTimeout(resolve, 5));
        tellTeamInboxChanged("home");
        rerender({ who: { ...myself, teamId: "other" } });
        // The server's time is read when it is asked. Read earlier, a busy machine's delay
        // counted as a difference between the two clocks and `told` was new again (MIP-4164).
        loadInbox.mockImplementation(async () => answer(told, row(9)));
        await changed("home");
        expect(toasts.map((t) => t.id)).toEqual(["inbox:9"]);
        expect(toasts[0].title).toContain("Night Bakery • ");
    });

    it("is read again, without an error message, when the server did not answer", async () => {
        const { toasts } = mount();
        loadInbox.mockResolvedValueOnce(undefined);
        await changed();
        expect(toasts).toEqual([]);
        expect(loadInbox.mock.calls[0][4]).toBe(true);
        loadInbox.mockResolvedValue(answer(row(9)));
        window.dispatchEvent(new Event("online"));
        await waitFor(() => expect(toasts.map((t) => t.id)).toEqual(["inbox:9"]));
    });

    it("is given up after four failed reads", async () => {
        mount();
        loadInbox.mockResolvedValue(undefined);
        await changed();
        for (let i = 0; i < 6; i += 1) {
            window.dispatchEvent(new Event("online"));
            await settled();
        }
        expect(loadInbox).toHaveBeenCalledTimes(4);
    });

    it("is found after the connection was down", async () => {
        const { toasts } = mount();
        loadInbox.mockResolvedValue(answer(row(9)));
        void requestInboxResync("server");
        await settled();
        expect(loadInbox).not.toHaveBeenCalled();
        void requestInboxResync("reconnect");
        await waitFor(() => expect(toasts.map((t) => t.id)).toEqual(["inbox:9"]));
        expect(loadInbox.mock.calls.map(([teamId]) => teamId)).toEqual(["other"]);
    });

    it("is quiet when the push's card was shown before the person came back", async () => {
        const { toasts } = mount();
        pushCardShown("inbox:9");
        loadInbox.mockResolvedValue(answer(row(9)));
        await changed();
        expect(toasts).toEqual([]);
    });

    it("leaves the notice about the trial to the open team's own row", async () => {
        const { toasts } = mount();
        loadInbox.mockResolvedValue(
            answer(row(9, { itemOptionals: { kind: "core_trial_notice" } }))
        );
        await changed();
        expect(toasts).toEqual([]);
    });

    it("shows also while the open team's Inbox is on screen", async () => {
        window.history.replaceState({}, "", "/workspace/inbox/activities");
        const { toasts } = mount();
        loadInbox.mockResolvedValue(answer(row(9)));
        await changed();
        expect(toasts).toHaveLength(1);
    });

    it("reads once more, not once for each change, while it is reading", async () => {
        mount();
        let done: (value: object) => void = () => undefined;
        loadInbox.mockReturnValueOnce(new Promise((resolve) => (done = resolve)));
        loadInbox.mockResolvedValue(answer());
        await changed();
        for (let i = 0; i < 5; i += 1) tellTeamInboxChanged("other");
        done(answer());
        await waitFor(() => expect(loadInbox).toHaveBeenCalledTimes(2));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(loadInbox).toHaveBeenCalledTimes(2);
    });

    it("asks for nothing about the open team", async () => {
        mount();
        tellTeamInboxChanged("home");
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(loadInbox).not.toHaveBeenCalled();
    });

    it("knows a team joined since the list was read, and none it is only a guest of", async () => {
        const { toasts } = mount();
        const guest = { teamId: "host", teamName: "Host", isGuest: true } as Team;
        rememberTeamList("me", [HOME]);
        loadMyTeams.mockResolvedValue([HOME, OTHER, guest]);
        loadInbox.mockResolvedValue(answer(row(9)));
        await changed();
        expect(toasts).toHaveLength(1);
        tellTeamInboxChanged("host");
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(loadInbox).toHaveBeenCalledTimes(1);
        expect(cachedTeamList("me")).toHaveLength(2);
    });
});

describe("a row another person's browser relays, which names no team", () => {
    const relay = async (message: object) => {
        const on: Record<string, (message: object) => Promise<void>> = {};
        const socket = { on: (name: string, fn: never) => (on[name] = fn), off: vi.fn() };
        const notify = vi.fn();
        const repaint = vi.fn();
        const resync = vi.fn();
        window.addEventListener(INBOX_RESYNC_EVENT, resync);
        setupWebSocketHandlers(
            socket as never,
            myself,
            "token-1",
            null,
            0,
            vi.fn(),
            repaint,
            { allChats: [] } as never,
            {} as never,
            { notify } as never
        );
        await on.message(message);
        window.removeEventListener(INBOX_RESYNC_EVENT, resync);
        return { notify, resync };
    };
    const request = { wsType: "inbox", alreadyExist: false, data: row(9, { itemType: 1 }) };

    it("is read from the server, which knows its team, and not put in the open team", async () => {
        const { notify, resync } = await relay(request);
        expect(resync).toHaveBeenCalledTimes(1);
        // The sync announces it.
        expect(notify).not.toHaveBeenCalled();
    });
});
