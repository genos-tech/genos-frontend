import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    activityChannel,
    inboxChannel,
    tasksChannel,
    usersChannel,
} from "../../db/workers/channels";
import {
    loadV3SpecificMessages,
    readV3CachedMessages,
} from "../../features/chat/services/loadV3SpecificMessages";
import { INBOX_FOCUS_RESYNC_MS, inboxSyncAgeMs } from "../../features/inbox/inboxResyncEvent";
import { channelService } from "../../services/channel/channelService";
import { loadInitialData } from "../../services/loadInitialData";
import { refreshAllData } from "../../services/refreshAllData";
import { syncStatus } from "../../services/syncStatus";
import type { UserProps } from "../../types/admin";

// ---------------------------------------------------------------------------
// Shared mocks
//
// `../../db/workers/channels` is mocked so the real module — which uses
// Vite-only `*.ts?worker` imports that don't resolve under Vitest — is never
// evaluated. Each exported channel becomes a `{ request: vi.fn() }` stub so we
// can assert orchestration (which requests fire, with what payloads).
//
// `../channel/channelService` and `loadV3SpecificMessages` are mocked for the
// `loadInitialData` hook so we can drive the v3 snapshot deterministically.
// ---------------------------------------------------------------------------

// Factories are inlined inside the `vi.mock` factories below because those
// factory functions are hoisted above any top-level declarations.
vi.mock("../../db/workers/channels", () => ({
    inboxChannel: { request: vi.fn() },
    activityChannel: { request: vi.fn() },
    usersChannel: { request: vi.fn() },
    tasksChannel: { request: vi.fn() },
    notesChannel: { request: vi.fn() },
}));

// The mutable snapshot state lives ON the mocked module object so tests can
// reach it via `channelService.__snapshot` without tripping the hoist rule.
vi.mock("../../services/channel/channelService", () => {
    const snapshot = {
        hydrated: false,
        channels: new Map(),
        membersByChannel: new Map(),
        messagesByChannel: new Map(),
        flagByMessageId: new Map(),
    };
    return {
        channelService: {
            __snapshot: snapshot,
            getSnapshot: vi.fn(() => snapshot),
            subscribe: vi.fn(() => () => {}),
            syncChannel: vi.fn().mockResolvedValue(undefined),
            // `refreshAllData` re-pulls the channel list on wake so a
            // cross-device read syncs the unread badge.
            refreshChannels: vi.fn().mockResolvedValue(undefined),
        },
    };
});

vi.mock("../../features/chat/services/loadV3SpecificMessages", () => ({
    loadV3SpecificMessages: vi.fn().mockResolvedValue([]),
    // Synchronous snapshot read used by the cache-first boot restore.
    readV3CachedMessages: vi.fn(() => []),
}));

// Typed accessors for the mocked channel `request` fns.
const inboxReq = inboxChannel.request as ReturnType<typeof vi.fn>;
const activityReq = activityChannel.request as ReturnType<typeof vi.fn>;
const usersReq = usersChannel.request as ReturnType<typeof vi.fn>;
const tasksReq = tasksChannel.request as ReturnType<typeof vi.fn>;
const syncChannelMock = channelService.syncChannel as ReturnType<typeof vi.fn>;
const loadV3Mock = loadV3SpecificMessages as ReturnType<typeof vi.fn>;
const readV3Mock = readV3CachedMessages as ReturnType<typeof vi.fn>;
// Live, mutable snapshot object the hook reads through getSnapshot(). We
// mutate its fields in place so the same reference stays wired to the mock.
type BaseSnapshot = {
    hydrated: boolean;
    channels: Map<string, unknown>;
    membersByChannel: Map<string, unknown>;
    messagesByChannel: Map<string, unknown>;
    flagByMessageId: Map<string, unknown>;
};
const snapshotState = (channelService as unknown as { __snapshot: BaseSnapshot }).__snapshot;

const myself: UserProps = {
    teamId: "t1",
    teamName: "Team",
    userId: "u-me",
    userName: "Me",
    userEmail: "me@example.test",
    avatarImgPath: "",
    tsLastSeen: "",
    tsJoined: "",
};

const resetSnapshot = () => {
    snapshotState.hydrated = false;
    snapshotState.channels = new Map();
    snapshotState.membersByChannel = new Map();
    snapshotState.messagesByChannel = new Map();
    snapshotState.flagByMessageId = new Map();
};

beforeEach(() => {
    vi.clearAllMocks();
    syncStatus.__reset();
    localStorage.clear();
    resetSnapshot();
    // Default: every channel request resolves. teamMembers MUST resolve truthy
    // because loadInitialData's `.then` checks `if (members)` before flagging
    // the section loaded.
    inboxReq.mockResolvedValue(undefined);
    activityReq.mockResolvedValue(undefined);
    usersReq.mockResolvedValue([{ userId: "u-1" }]);
    tasksReq.mockResolvedValue(undefined);
    syncChannelMock.mockResolvedValue(undefined);
    loadV3Mock.mockResolvedValue([]);
    readV3Mock.mockReturnValue([]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
});

// ===========================================================================
// refreshAllData
// ===========================================================================
describe("refreshAllData", () => {
    const onIDBRefreshed = vi.fn().mockResolvedValue(undefined);

    beforeEach(() => {
        onIDBRefreshed.mockClear().mockResolvedValue(undefined);
    });

    afterEach(() => {
        // Defensive: ensure fake timers never leak into a later test even if
        // an assertion in the timeout test throws before its cleanup runs.
        vi.useRealTimers();
    });

    it("returns early without running any channel request when accessToken is missing", async () => {
        await refreshAllData({
            myself,
            accessToken: null,
            currentProjectId: 5,
            onIDBRefreshed,
        });

        expect(inboxReq).not.toHaveBeenCalled();
        expect(activityReq).not.toHaveBeenCalled();
        expect(usersReq).not.toHaveBeenCalled();
        expect(tasksReq).not.toHaveBeenCalled();
        expect(onIDBRefreshed).not.toHaveBeenCalled();
    });

    it("returns early when myself.userId is empty", async () => {
        await refreshAllData({
            myself: { ...myself, userId: "" },
            accessToken: "tok",
            currentProjectId: 5,
            onIDBRefreshed,
        });

        expect(inboxReq).not.toHaveBeenCalled();
        expect(onIDBRefreshed).not.toHaveBeenCalled();
    });

    it("fires inbox, activity, and team-member loaders and then re-pulls IDB", async () => {
        await refreshAllData({
            myself,
            accessToken: "tok",
            currentProjectId: null,
            onIDBRefreshed,
        });

        expect(inboxReq).toHaveBeenCalledWith("loadInbox", { myself, accessToken: "tok" });
        // No `forceFull`: the loader asks for a delta and the ids still unread (MIP-2722).
        expect(activityReq).toHaveBeenCalledWith("loadActivityHistory", {
            myself,
            accessToken: "tok",
        });
        expect(usersReq).toHaveBeenCalledWith("loadTeamMembers", { myself, accessToken: "tok" });
        // Wake also re-pulls the channel list for cross-device chat unread.
        expect(channelService.refreshChannels).toHaveBeenCalled();
        // null project id => no tasks load
        expect(tasksReq).not.toHaveBeenCalled();
        expect(onIDBRefreshed).toHaveBeenCalledTimes(1);
    });

    it("stamps the inbox sync clock as it starts, so the focus resync does not repeat it", async () => {
        // The focus resync (`useInboxResync`) syncs only when the last sync is a
        // minute old. The wake refresh is a sync too, and it begins in the same
        // event, so the stamp has to be synchronous with the request.
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(Date.now() + 24 * 60 * 60_000);
        expect(inboxSyncAgeMs()).toBeGreaterThan(INBOX_FOCUS_RESYNC_MS);

        const run = refreshAllData({
            myself,
            accessToken: "tok",
            currentProjectId: null,
            onIDBRefreshed,
        });
        expect(inboxSyncAgeMs()).toBeLessThan(1);
        await run;
    });

    it("loads project tasks only for a positive project id", async () => {
        await refreshAllData({
            myself,
            accessToken: "tok",
            currentProjectId: 42,
            onIDBRefreshed,
        });

        expect(tasksReq).toHaveBeenCalledWith("loadProjectTasks", {
            myself,
            projectId: 42,
            accessToken: "tok",
            // The ongoing statuses: what the table opens on (MIP-2000).
            statuses: ["Open", "WIP", "Blocked", "Pending"],
        });
    });

    it("skips project tasks for currentProjectId of 0 or a negative value", async () => {
        await refreshAllData({
            myself,
            accessToken: "tok",
            currentProjectId: 0,
            onIDBRefreshed,
        });
        expect(tasksReq).not.toHaveBeenCalled();

        await refreshAllData({
            myself,
            accessToken: "tok",
            currentProjectId: -3,
            onIDBRefreshed,
        });
        expect(tasksReq).not.toHaveBeenCalled();
    });

    it("logs but tolerates a rejected channel call and still re-pulls IDB (allSettled)", async () => {
        inboxReq.mockRejectedValue(new Error("inbox boom"));

        await refreshAllData({
            myself,
            accessToken: "tok",
            currentProjectId: null,
            onIDBRefreshed,
        });

        expect(console.warn).toHaveBeenCalledWith(
            "[refreshAllData] channel call failed",
            expect.any(Error)
        );
        // The other loaders still ran, and the IDB re-pull still fired.
        expect(activityReq).toHaveBeenCalled();
        expect(onIDBRefreshed).toHaveBeenCalledTimes(1);
    });

    it("logs and resolves when onIDBRefreshed throws", async () => {
        onIDBRefreshed.mockRejectedValue(new Error("repull boom"));

        await expect(
            refreshAllData({
                myself,
                accessToken: "tok",
                currentProjectId: null,
                onIDBRefreshed,
            })
        ).resolves.toBeUndefined();

        expect(console.error).toHaveBeenCalledWith(
            "[refreshAllData] onIDBRefreshed threw",
            expect.any(Error)
        );
    });

    it("rejects a request that never settles via the 20s timeout, still re-pulling IDB", async () => {
        vi.useFakeTimers();
        // inbox never settles -> withTimeout should reject it after 20s.
        inboxReq.mockReturnValue(new Promise(() => {}));

        const promise = refreshAllData({
            myself,
            accessToken: "tok",
            currentProjectId: null,
            onIDBRefreshed,
        });

        // Advance past REQUEST_TIMEOUT_MS, flushing microtasks so allSettled and
        // the subsequent onIDBRefreshed actually run.
        await vi.advanceTimersByTimeAsync(20_000);
        await promise;

        expect(console.warn).toHaveBeenCalledWith(
            "[refreshAllData] channel call failed",
            expect.objectContaining({ message: expect.stringContaining("timed out") })
        );
        expect(onIDBRefreshed).toHaveBeenCalledTimes(1);
    });
});

// ===========================================================================
// loadInitialData (React hook)
// ===========================================================================
describe("loadInitialData", () => {
    const render = (
        opts: {
            accessToken?: string | null;
            user?: UserProps;
            firstRefreshDone?: boolean;
        } = {}
    ) => {
        const setIsLoading = vi.fn();
        const setCurrentMainChat = vi.fn();
        const result = renderHook(() =>
            loadInitialData(
                opts.user ?? myself,
                opts.accessToken === undefined ? "tok" : opts.accessToken,
                setIsLoading,
                setCurrentMainChat,
                // Default true (as if App's first background refresh already
                // landed) so the boot gate can close; cold-start tests pass false.
                opts.firstRefreshDone ?? true
            )
        );
        return { setIsLoading, setCurrentMainChat, ...result };
    };

    // Lint (exhaustive-deps): the ceiling reads the setter it started with.
    it("does not restart the spinner ceiling when the setter is a new function", () => {
        vi.useFakeTimers();
        const first = vi.fn();
        const later = vi.fn();
        const hook = renderHook(
            (setIsLoading: (state: boolean) => void) =>
                loadInitialData(myself, null, setIsLoading, vi.fn(), false),
            { initialProps: first }
        );
        vi.advanceTimersByTime(5_000);
        hook.rerender(later);
        vi.advanceTimersByTime(3_000);
        expect(first).toHaveBeenCalledWith(false);
        vi.advanceTimersByTime(10_000);
        expect(later).not.toHaveBeenCalled();
        vi.useRealTimers();
    });

    it("does not fire channel requests when auth is not ready (no token)", () => {
        render({ accessToken: null });
        expect(inboxReq).not.toHaveBeenCalled();
        expect(activityReq).not.toHaveBeenCalled();
        expect(usersReq).not.toHaveBeenCalled();
    });

    it("fires cache reads (pop*) — not the network loaders — on a ready boot", async () => {
        render();
        await waitFor(() => {
            expect(inboxReq).toHaveBeenCalledWith("popInboxItems", {});
        });
        expect(activityReq).toHaveBeenCalledWith("popActivityMessages", { myself });
        expect(usersReq).toHaveBeenCalledWith("popTeamMembers", { myself });
        // The network hydration moved out of the boot gate — App owns it now
        // (refreshAllData). The gate must NOT fire the network loaders itself.
        expect(inboxReq).not.toHaveBeenCalledWith("loadInbox", expect.anything());
        expect(activityReq).not.toHaveBeenCalledWith("loadActivityHistory", expect.anything());
        expect(usersReq).not.toHaveBeenCalledWith("loadTeamMembers", expect.anything());
    });

    it("skips project tasks (and marks them loaded) when no lastProjectId is stored", async () => {
        render();
        await waitFor(() => expect(inboxReq).toHaveBeenCalled());
        expect(tasksReq).not.toHaveBeenCalled();
    });

    it("reads cached project tasks with the numeric lastProjectId from localStorage", async () => {
        localStorage.setItem("lastProjectId", "77");
        render();
        await waitFor(() => {
            expect(tasksReq).toHaveBeenCalledWith("popSpecificProjectTasks", {
                projectId: 77,
                targetStatuses: expect.any(Array),
            });
        });
    });

    it("fails open on a project-tasks rejection: logs the error but still marks tasks loaded", async () => {
        // The catch deliberately calls setIsProjectTasksLoaded(true) so a
        // failed project load doesn't hang the six-flag boot gate forever.
        // We confirm the gate still completes (setIsLoading(false)).
        snapshotState.hydrated = true; // let the rest of the boot gate close too
        localStorage.setItem("lastProjectId", "5");
        tasksReq.mockRejectedValue(new Error("tasks boom"));
        const { setIsLoading } = render();

        await waitFor(() =>
            expect(console.error).toHaveBeenCalledWith(
                "Failed initial project tasks cache read",
                expect.any(Error)
            )
        );
        await waitFor(() => expect(setIsLoading).toHaveBeenCalledWith(false));
    });

    it("sets isLoading(false) once every section is loaded (no last chat, no project)", async () => {
        // hydrated snapshot so the channels-hydrated flag flips true.
        snapshotState.hydrated = true;
        const { setIsLoading } = render();
        await waitFor(() => expect(setIsLoading).toHaveBeenCalledWith(false));
    });

    it("lands on the default chat when lastChatType is unset but channels hydrated", async () => {
        snapshotState.hydrated = true;
        const { setCurrentMainChat, setIsLoading } = render();
        // No saved chat type -> the restore path is skipped entirely. Sync on
        // the boot gate closing (setIsLoading(false)) instead of a log line.
        await waitFor(() => expect(setIsLoading).toHaveBeenCalledWith(false));
        // No chat restore attempted.
        expect(readV3Mock).not.toHaveBeenCalled();
        expect(setCurrentMainChat).not.toHaveBeenCalled();
    });

    it("clears a stale legacy integer chatId and falls back to the default chat", async () => {
        snapshotState.hydrated = true;
        localStorage.setItem("lastChatType", "1");
        localStorage.setItem("lastDMChatId", "3"); // legacy integer, not a UUID
        const { setCurrentMainChat } = render();

        await waitFor(() => expect(setCurrentMainChat).toHaveBeenCalled());
        expect(localStorage.getItem("lastDMChatId")).toBeNull();
        expect(setCurrentMainChat).toHaveBeenCalledWith(
            expect.objectContaining({ chatId: "", chatType: -1 })
        );
        // Restore is short-circuited before any v3 message fetch.
        expect(readV3Mock).not.toHaveBeenCalled();
    });

    it("uses the default chat when a valid chat type has no stored chat id", async () => {
        snapshotState.hydrated = true;
        localStorage.setItem("lastChatType", "1"); // valid type, but no lastDMChatId stored
        const { setCurrentMainChat } = render();

        await waitFor(() =>
            expect(setCurrentMainChat).toHaveBeenCalledWith(
                expect.objectContaining({ chatId: "", chatType: -1 })
            )
        );
        expect(readV3Mock).not.toHaveBeenCalled();
    });

    it("falls back to default chat when the UUID chat is not yet in the v3 store", async () => {
        snapshotState.hydrated = true;
        const uuid = "11111111-1111-1111-1111-111111111111";
        localStorage.setItem("lastChatType", "2");
        localStorage.setItem("lastGMChatId", uuid);
        // snapshot.channels is empty => channel not found branch.
        const { setCurrentMainChat } = render();

        await waitFor(() => expect(setCurrentMainChat).toHaveBeenCalled());
        expect(setCurrentMainChat).toHaveBeenCalledWith(
            expect.objectContaining({ chatId: "", chatType: -1 })
        );
        expect(readV3Mock).not.toHaveBeenCalled();
    });

    // A restored project chat is the open chat until another is picked: nothing rebuilds it,
    // so it has to carry its project from the start (MIP-3056).
    it.each([
        ["with cached messages", [{ messageId: 5, contentText: "hi", tsSent: "2026-12-01" }]],
        ["with nothing cached", []],
    ])("restores a project chat with its project, %s", async (_name, cached) => {
        const uuid = "33333333-3333-3333-3333-333333333333";
        snapshotState.hydrated = true;
        snapshotState.channels = new Map([
            [uuid, { id: uuid, kind: 3, projectId: 42, title: "Roadmap", isPrivate: false }],
        ]);
        readV3Mock.mockReturnValue(cached as never);
        localStorage.setItem("lastChatType", "3");
        localStorage.setItem("lastPMChatId", uuid);
        const { setCurrentMainChat } = render();

        await waitFor(() => expect(setCurrentMainChat).toHaveBeenCalled());
        expect(setCurrentMainChat).toHaveBeenCalledWith(
            expect.objectContaining({
                chatId: uuid,
                project: { projectId: 42, projectName: "Roadmap", projectTags: [] },
            })
        );
    });

    // The restored direct message is the one the chat list would open (MIP-3691): the header
    // reads its name, picture and presence from the partner this builds.
    const dmUuid = "44444444-4444-4444-4444-444444444444";
    const restoreDm = async (row: Record<string, unknown>, members?: unknown[]) => {
        snapshotState.hydrated = true;
        snapshotState.channels = new Map([
            [dmUuid, { id: dmUuid, kind: 1, title: "", isPrivate: true, ...row }],
        ]);
        if (members) snapshotState.membersByChannel = new Map([[dmUuid, members]]);
        readV3Mock.mockReturnValue([]);
        localStorage.setItem("lastChatType", "1");
        localStorage.setItem("lastDMChatId", dmUuid);
        const { setCurrentMainChat } = render();
        await waitFor(() => expect(setCurrentMainChat).toHaveBeenCalled());
        return setCurrentMainChat.mock.calls[0][0];
    };

    it("restores a direct message with its partner's name before the roster is cached", async () => {
        const chat = await restoreDm({
            dmPartner: { userId: "u-carol", userName: "Carol", avatarImgPath: "c.png" },
        });

        expect(chat.chatName).toBe("Carol");
        expect(chat.dmPartnerUser).toMatchObject({
            userId: "u-carol",
            userName: "Carol",
            avatarImgPath: "c.png",
        });
    });

    it("restores a direct message's partner from the cached roster", async () => {
        const chat = await restoreDm({}, [
            { userId: "u-me", tsJoined: "j1" },
            { userId: "u-carol", tsJoined: "j2", user: { userName: "Carol" } },
        ]);

        expect(chat.chatName).toBe("Carol");
        expect(chat.dmPartnerUser).toMatchObject({ userId: "u-carol", tsJoined: "j2" });
    });

    it("restores a direct message with yourself as yours", async () => {
        const chat = await restoreDm({}, [{ userId: "u-me", user: { userName: "Me" } }]);

        expect(chat.dmPartnerUser.userId).toBe("u-me");
    });

    it("hydrates the last chat from the v3 snapshot when the UUID channel exists", async () => {
        const uuid = "22222222-2222-2222-2222-222222222222";
        snapshotState.hydrated = true;
        snapshotState.channels = new Map([
            [
                uuid,
                {
                    id: uuid,
                    kind: 2,
                    title: "Design GM",
                    isPrivate: true,
                    profileImageUrl: "http://img/x.png",
                    tsUpdated: "2026-02-02T00:00:00Z",
                },
            ],
        ]);
        snapshotState.membersByChannel = new Map([
            [
                uuid,
                [
                    { userId: "u-me", tsJoined: "j1" },
                    { userId: "u-partner", tsJoined: "j2" },
                ],
            ],
        ]);
        readV3Mock.mockReturnValue([
            { messageId: 99, contentText: "hello", tsSent: "2026-02-02T01:00:00Z" },
        ]);

        localStorage.setItem("lastChatType", "2");
        localStorage.setItem("lastGMChatId", uuid);
        const { setCurrentMainChat } = render();

        // Cache read is synchronous; the network sync fires in the background.
        await waitFor(() => expect(readV3Mock).toHaveBeenCalledWith(uuid, 2));
        expect(syncChannelMock).toHaveBeenCalledWith(uuid);
        await waitFor(() => expect(setCurrentMainChat).toHaveBeenCalled());

        const chat = setCurrentMainChat.mock.calls[0][0];
        expect(chat).toMatchObject({
            chatId: uuid,
            chatName: "Design GM",
            chatType: 2,
            isPrivate: true,
            profileImagePath: "http://img/x.png",
            lastReadMessageId: "99",
            latestMessageText: "hello",
            TSLastMessage: "2026-02-02T01:00:00Z",
        });
        // A group chat has no partner: its header must not show a member's status.
        expect(chat.dmPartnerUser.userId).toBe("");
        expect(chat.messages).toHaveLength(1);
    });

    it("falls back to default chat when the cached-message read throws during restore", async () => {
        const uuid = "33333333-3333-3333-3333-333333333333";
        snapshotState.hydrated = true;
        snapshotState.channels = new Map([[uuid, { id: uuid, title: "X", isPrivate: false }]]);
        readV3Mock.mockImplementation(() => {
            throw new Error("cache boom");
        });

        localStorage.setItem("lastChatType", "3");
        localStorage.setItem("lastPMChatId", uuid);
        const { setCurrentMainChat } = render();

        await waitFor(() =>
            expect(console.error).toHaveBeenCalledWith(
                "Failed initial chat hydrate",
                expect.any(Error)
            )
        );
        expect(setCurrentMainChat).toHaveBeenCalledWith(
            expect.objectContaining({ chatId: "", chatType: -1 })
        );
    });

    it("still reveals the shell when the team-member cache read is empty", async () => {
        snapshotState.hydrated = true;
        usersReq.mockResolvedValue([]);
        const { setIsLoading } = render();
        await waitFor(() => expect(setIsLoading).toHaveBeenCalledWith(false));
    });

    it("logs and fails open when the inbox cache read rejects", async () => {
        inboxReq.mockRejectedValue(new Error("inbox fail"));
        render();
        await waitFor(() =>
            expect(console.error).toHaveBeenCalledWith(
                "Failed initial inbox cache read",
                expect.any(Error)
            )
        );
    });

    // --- cache-first gate: cold vs warm --------------------------------------

    it("holds the shell on a cold cache until the first refresh completes", async () => {
        snapshotState.hydrated = true;
        // No hydrated marker (cold) + firstRefreshDone=false → gate stays open.
        const { setIsLoading } = render({ firstRefreshDone: false });
        await waitFor(() => expect(inboxReq).toHaveBeenCalled());
        expect(setIsLoading).not.toHaveBeenCalledWith(false);
    });

    it("a cold boot reveals the shell once the first refresh is over, and marks the team warm only if it worked (MIP-1298)", async () => {
        snapshotState.hydrated = true;
        const ok = render({ firstRefreshDone: true });
        await waitFor(() => expect(ok.setIsLoading).toHaveBeenCalledWith(false));
        expect(localStorage.getItem("genos.hydrated.v1")).toBe(myself.teamId);
        ok.unmount();

        localStorage.clear();
        syncStatus.report("inbox", false);
        const failed = render({ firstRefreshDone: true });
        await waitFor(() => expect(failed.setIsLoading).toHaveBeenCalledWith(false));
        // Shown (the error states say what happened), but the next boot stays cold.
        expect(localStorage.getItem("genos.hydrated.v1")).toBeNull();
        syncStatus.__reset();
    });

    it("reveals a warm cache immediately, without waiting for a refresh", async () => {
        snapshotState.hydrated = true;
        // Hydrated marker matches the team → warm → reveal even if the first
        // refresh hasn't landed yet.
        localStorage.setItem("genos.hydrated.v1", myself.teamId);
        const { setIsLoading } = render({ firstRefreshDone: false });
        await waitFor(() => expect(setIsLoading).toHaveBeenCalledWith(false));
    });
});

// ===========================================================================
// analytics
//
// Module-level `initialized` / `userEnabled` state means each test re-imports
// the module under a fresh module registry (vi.resetModules) and grabs BOTH
// `posthog` and `analytics` from the SAME reset cycle, so assertions target the
// live mock instances. env is stubbed per-test.
// ===========================================================================
describe("analytics", () => {
    const PREF_KEY = "genos-analytics-preferences:v1";
    const CONSENT_KEY = "genos-marketing-consent:v1";

    const loadAnalytics = async () => {
        vi.resetModules();
        const posthog = (await import("posthog-js")).default;
        const mod = await import("../../services/analytics");
        return { posthog, analytics: mod.analytics };
    };

    beforeEach(() => {
        vi.doMock("posthog-js", () => ({
            default: {
                init: vi.fn(),
                capture: vi.fn(),
                identify: vi.fn(),
                reset: vi.fn(),
                unregister: vi.fn(),
                opt_in_capturing: vi.fn(),
                opt_out_capturing: vi.fn(),
            },
        }));
        localStorage.clear();
        // The app starts the library only after "Accept" (MIP-1781); these tests are about what
        // it does once started.
        localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice: "accepted", v: 1 }));
    });

    afterEach(() => {
        vi.doUnmock("posthog-js");
        vi.unstubAllEnvs();
    });

    it("init no-ops when the posthog key/host env is missing", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "");
        vi.stubEnv("VITE_POSTHOG_HOST", "");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        expect(posthog.init).not.toHaveBeenCalled();
    });

    it("init configures posthog with the env key/host", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();

        expect(posthog.init).toHaveBeenCalledTimes(1);
        expect(posthog.init).toHaveBeenCalledWith(
            "phc_key",
            expect.objectContaining({
                api_host: "https://ph.example",
                autocapture: false,
                capture_pageview: false,
                disable_session_recording: true,
                persistence: "localStorage+cookie",
            })
        );
    });

    it("init does not load posthog-js at all before anyone pressed Accept (MIP-1781)", async () => {
        localStorage.removeItem(CONSENT_KEY);
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();

        expect(posthog.init).not.toHaveBeenCalled();
        expect(analytics.isEnabled()).toBe(false);
    });

    it("init does not load posthog-js at all when the stored preference is opted out", async () => {
        // Opt-out by default still writes the cookie + storage and fetches config.js
        // (MIP-1742 probe), so an opted-out visitor must never reach posthog.init.
        localStorage.setItem(PREF_KEY, JSON.stringify({ enabled: false }));
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();

        expect(posthog.init).not.toHaveBeenCalled();
        expect(analytics.isEnabled()).toBe(false);
    });

    it("turning analytics back on after an opted-out boot loads posthog-js and opts in", async () => {
        localStorage.setItem(PREF_KEY, JSON.stringify({ enabled: false }));
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        analytics.setEnabled(true);
        await analytics.whenReady();

        expect(posthog.init).toHaveBeenCalledTimes(1);
        expect(posthog.opt_in_capturing).toHaveBeenCalledTimes(1);
        analytics.capture("$pageview", { path: "/workspace" });
        expect(posthog.capture).toHaveBeenCalledWith("$pageview", { path: "/workspace" });
    });

    it("turning analytics on never loads posthog-js on a page that has not entered the app", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.setEnabled(true); // the footer's "turn on", on a marketing page
        await analytics.whenReady();

        expect(posthog.init).not.toHaveBeenCalled();
    });

    it("persistEnabled stores the preference under the Settings key, in the Settings shape", async () => {
        const { analytics } = await loadAnalytics();

        analytics.persistEnabled(false);
        expect(JSON.parse(localStorage.getItem(PREF_KEY) ?? "null")).toEqual({ enabled: false });
        expect(analytics.readStoredEnabled()).toBe(false);
        expect(analytics.isEnabled()).toBe(false);

        analytics.persistEnabled(true);
        expect(JSON.parse(localStorage.getItem(PREF_KEY) ?? "null")).toEqual({ enabled: true });
        expect(analytics.readStoredEnabled()).toBe(true);
    });

    it("persistEnabled(false) after posthog-js started opts it out and resets the identity", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        analytics.persistEnabled(false);

        expect(posthog.opt_out_capturing).toHaveBeenCalledTimes(1);
        expect(posthog.reset).toHaveBeenCalledTimes(1);
    });

    it("persistEnabled does not throw when storage is blocked", async () => {
        const { analytics } = await loadAnalytics();
        const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        try {
            expect(() => analytics.persistEnabled(false)).not.toThrow();
        } finally {
            spy.mockRestore();
        }
    });

    it("init treats a malformed preferences JSON as enabled", async () => {
        localStorage.setItem(PREF_KEY, "{not json");
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();

        expect(posthog.init).toHaveBeenCalledTimes(1);
    });

    it("init is idempotent (second call no-ops)", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        analytics.init();
        await analytics.whenReady();
        expect(posthog.init).toHaveBeenCalledTimes(1);
    });

    it("capture no-ops when not initialized", async () => {
        const { posthog, analytics } = await loadAnalytics();
        analytics.capture("$pageview", { path: "/" });
        expect(posthog.capture).not.toHaveBeenCalled();
    });

    it("capture forwards event + properties once initialized and enabled", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        analytics.capture("$pageview", { path: "/home" });
        expect(posthog.capture).toHaveBeenCalledWith("$pageview", { path: "/home" });
    });

    it("capture no-ops when the user has opted out after init", async () => {
        localStorage.setItem(PREF_KEY, JSON.stringify({ enabled: false }));
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init(); // userEnabled becomes false from storage
        await analytics.whenReady();
        analytics.capture("$pageview");
        expect(posthog.capture).not.toHaveBeenCalled();
    });

    it("identify no-ops when not initialized", async () => {
        const { posthog, analytics } = await loadAnalytics();
        analytics.identify("user-1", { teamId: "t1" });
        expect(posthog.identify).not.toHaveBeenCalled();
    });

    it("identify no-ops on an empty distinctId even when initialized", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        analytics.identify("");
        expect(posthog.identify).not.toHaveBeenCalled();
    });

    it("identify forwards id + traits once initialized", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        analytics.identify("user-1", { teamId: "t1", role: "admin" });
        expect(posthog.identify).toHaveBeenCalledWith("user-1", { teamId: "t1", role: "admin" });
    });

    it("reset no-ops when not initialized", async () => {
        const { posthog, analytics } = await loadAnalytics();
        analytics.reset();
        expect(posthog.reset).not.toHaveBeenCalled();
    });

    it("reset forwards to posthog once initialized", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        analytics.reset();
        expect(posthog.reset).toHaveBeenCalledTimes(1);
    });

    it("setEnabled(true) opts in when initialized", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        analytics.setEnabled(true);
        expect(posthog.opt_in_capturing).toHaveBeenCalledTimes(1);
        expect(posthog.opt_out_capturing).not.toHaveBeenCalled();
    });

    it("setEnabled(false) opts out and resets when initialized", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        await analytics.whenReady();
        analytics.setEnabled(false);
        expect(posthog.opt_out_capturing).toHaveBeenCalledTimes(1);
        expect(posthog.reset).toHaveBeenCalledTimes(1);
        expect(posthog.opt_in_capturing).not.toHaveBeenCalled();
    });

    it("setEnabled before init does not touch posthog opt in/out", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        // Not initialized yet: setEnabled only flips the in-module flag.
        analytics.setEnabled(false);
        expect(posthog.opt_out_capturing).not.toHaveBeenCalled();
        expect(posthog.opt_in_capturing).not.toHaveBeenCalled();
        expect(posthog.reset).not.toHaveBeenCalled();
    });

    it("init re-reads the storage preference, clobbering a pre-init setEnabled(false)", async () => {
        // No stored preference => storage read yields enabled:true. A
        // setEnabled(false) before init is overwritten by init's storage read,
        // so capture is NOT gated afterward. This documents the actual
        // (slightly surprising) precedence.
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.setEnabled(false);
        analytics.init();
        await analytics.whenReady();
        analytics.capture("$pageview");
        expect(posthog.capture).toHaveBeenCalledTimes(1);
    });

    // posthog-js is a lazy chunk (MIP-1605): calls made while it loads are queued and
    // replayed in order, so the early pageview/identify of a session are not dropped.
    it("replays calls made before posthog-js has loaded, in order", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();
        const order: string[] = [];
        vi.mocked(posthog.init).mockImplementation(() => {
            order.push("init");
            return posthog;
        });
        vi.mocked(posthog.capture).mockImplementation(() => void order.push("capture"));
        vi.mocked(posthog.identify).mockImplementation(() => void order.push("identify"));

        analytics.init();
        analytics.capture("$pageview", { path: "/workspace" });
        analytics.identify("user-1", { teamId: "t1" });
        expect(order).toEqual([]); // nothing reaches posthog before the chunk is there

        await analytics.whenReady();
        expect(order).toEqual(["init", "capture", "identify"]);
        expect(posthog.capture).toHaveBeenCalledWith(
            "$pageview",
            { path: "/workspace" },
            { timestamp: expect.any(Date) }
        );
        expect(posthog.identify).toHaveBeenCalledWith("user-1", { teamId: "t1" });
    });

    it("an opt-out made while the chunk loads is replayed after init, and keeps it opted out", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        const { posthog, analytics } = await loadAnalytics();

        analytics.init();
        analytics.setEnabled(false);
        analytics.capture("$pageview"); // opted out: never queued
        await analytics.whenReady();

        expect(posthog.opt_out_capturing).toHaveBeenCalledTimes(1);
        expect(posthog.reset).toHaveBeenCalledTimes(1);
        expect(posthog.capture).not.toHaveBeenCalled();
    });

    it("stops queueing and never throws when the posthog-js chunk fails to load", async () => {
        vi.stubEnv("VITE_POSTHOG_KEY", "phc_key");
        vi.stubEnv("VITE_POSTHOG_HOST", "https://ph.example");
        vi.resetModules();
        vi.doMock("posthog-js", () => {
            throw new Error("chunk blocked");
        });
        const { analytics } = await import("../../services/analytics");

        analytics.init();
        expect(() => analytics.capture("$pageview")).not.toThrow();
        await expect(analytics.whenReady()).resolves.toBeUndefined();
        expect(() => {
            analytics.capture("$pageview");
            analytics.identify("user-1");
            analytics.reset();
            analytics.setEnabled(false);
            analytics.setEnabled(true);
        }).not.toThrow();
    });

    it("whenReady resolves when nothing was initialised", async () => {
        const { analytics } = await loadAnalytics();
        await expect(analytics.whenReady()).resolves.toBeUndefined();
    });
});
