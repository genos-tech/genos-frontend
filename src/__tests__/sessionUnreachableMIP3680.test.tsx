/**
 * MIP-3680: a page loaded while the API is unreachable has no access token, so no loader
 * asks for anything. The failed token renewal is reported as the `session` scope: every
 * empty surface says it could not load, the banner offers Retry, the cached chats are
 * read from IndexedDB, and all of it clears once a token arrives.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { act, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../context/AuthContext";
import { useAuth } from "../context/authState";
import { SyncAwareEmpty } from "../features/chat/components/sidebar/ChatList";
import { enFull as en } from "../i18n/locales/en/full";
import { channelService } from "../services/channel/channelService";
import { useChannelServiceBootstrap } from "../services/channel/useChannelServiceBootstrap";
import { syncStatus, useSyncBanner, useSyncFailure } from "../services/syncStatus";

const refreshSession = vi.fn();
vi.mock("../services/refreshSession", () => ({
    refreshSession: (...args: unknown[]) => refreshSession(...args),
}));
vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("../db/services/note.service", () => ({
    NoteService: class {
        getAllPersonalNotes = async () => [];
        getAllChatNotes = async () => [];
        getAllTaskNotes = async () => [];
    },
}));
vi.mock("../db/services/task.service", () => ({
    TaskService: class {
        getAllTasks = async () => [];
    },
}));
vi.mock("../db/utils/database", () => ({ DatabaseUtils: { sweepOrphanYjsDatabases: vi.fn() } }));
vi.mock("../services/analytics", () => ({ analytics: { reset: vi.fn() } }));
vi.mock("../services/privateProfileStore", () => ({
    clearPrivateProfile: vi.fn(),
    ensurePrivateProfile: vi.fn().mockResolvedValue({}),
    purgeStoredPrivateProfile: vi.fn(),
}));
vi.mock("../utils/editorDraftStorage", () => ({ clearAllEditorDrafts: vi.fn() }));
vi.mock("socket.io-client", () => ({
    io: () => ({ on: vi.fn(), off: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }),
}));

const failed = () => syncStatus.getSnapshot().failed;

beforeEach(() => {
    syncStatus.__reset();
    refreshSession.mockReset();
    localStorage.clear();
    vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
    vi.useRealTimers();
    channelService.setAccessToken(null);
    channelService.setCurrentUserId(null);
    vi.restoreAllMocks();
});

describe("syncStatus: the session could not be renewed", () => {
    it("fails every surface and raises the banner until it is forgotten", () => {
        const { result } = renderHook(() => ({
            channels: useSyncFailure("channels"),
            tasks: useSyncFailure("tasks:3"),
            none: useSyncFailure(),
            banner: useSyncBanner(),
        }));
        expect(result.current.channels.failed).toBe(false);

        act(() => syncStatus.report("session", false));
        expect(result.current.channels.failed).toBe(true);
        expect(result.current.tasks.failed).toBe(true);
        expect(result.current.none.failed).toBe(false);
        expect(result.current.banner.failed).toBe(true);

        act(() => syncStatus.forget("session"));
        expect(result.current.channels.failed).toBe(false);
        expect(result.current.banner.failed).toBe(false);
    });

    it("Retry renews the session, shown as retrying, not the loaders", async () => {
        const loaders = vi.fn();
        let finish = () => {};
        const renew = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
        syncStatus.setRetry(loaders);
        syncStatus.setSessionRetry(renew);
        syncStatus.report("session", false);

        syncStatus.retry();
        expect(renew).toHaveBeenCalledTimes(1);
        expect(loaders).not.toHaveBeenCalled();
        expect(syncStatus.getSnapshot().syncing).toBe(true);
        await act(async () => finish());
        expect(syncStatus.getSnapshot().syncing).toBe(false);

        syncStatus.forget("session");
        syncStatus.retry();
        expect(loaders).toHaveBeenCalledTimes(1);
    });

    it("leaves the timing to the session renewal: the automatic retry stays out", () => {
        vi.useFakeTimers();
        const loaders = vi.fn();
        const renew = vi.fn();
        syncStatus.setRetry(loaders);
        syncStatus.setSessionRetry(renew);
        syncStatus.report("session", false);
        vi.advanceTimersByTime(120_000);
        expect(renew).not.toHaveBeenCalled();
        expect(loaders).not.toHaveBeenCalled();

        // A loader that failed for its own reason is retried again once the session is back.
        syncStatus.report("inbox", false);
        syncStatus.forget("session");
        vi.advanceTimersByTime(5_000);
        expect(loaders).toHaveBeenCalledTimes(1);
    });

    it("an empty chat list says it could not load, not that there are none", () => {
        render(
            <CssVarsProvider>
                <SyncAwareEmpty hasAny={false} scope="channels">
                    <span data-testid="no-chats" />
                </SyncAwareEmpty>
            </CssVarsProvider>
        );
        act(() => syncStatus.report("session", false));
        expect(screen.queryByTestId("no-chats")).toBeNull();
        expect(screen.getByRole("alert")).toHaveTextContent(en.common.feedback.sync.chatsFailed);
    });
});

let token: string | null = null;
const Probe = () => {
    token = useAuth().accessToken;
    return null;
};

describe("start-up token renewal", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        token = null;
        window.history.pushState({}, "", "/workspace/chat/dm");
    });

    const app = () =>
        render(
            <AuthProvider>
                <Probe />
            </AuthProvider>
        );
    const advance = (ms: number) =>
        act(async () => {
            await vi.advanceTimersByTimeAsync(ms);
        });

    it("reports an unreachable API and clears it once a token arrives", async () => {
        refreshSession.mockResolvedValueOnce({ kind: "transient" });
        refreshSession.mockResolvedValue({ kind: "ok", access: "tok" });
        app();
        await advance(0);
        expect(failed()).toEqual(["session"]);

        await advance(2_000);
        expect(token).toBe("tok");
        expect(failed()).toEqual([]);
    });

    it("Retry asks at once and leaves one retry timer behind", async () => {
        refreshSession.mockResolvedValue({ kind: "transient" });
        app();
        await advance(0);
        expect(refreshSession).toHaveBeenCalledTimes(1);

        await act(async () => syncStatus.retry());
        expect(refreshSession).toHaveBeenCalledTimes(2);
        // The next one is on the backoff's second step (5 s), from the Retry only.
        await advance(4_999);
        expect(refreshSession).toHaveBeenCalledTimes(2);
        await advance(1);
        expect(refreshSession).toHaveBeenCalledTimes(3);
    });
});

describe("cached chats without a token", () => {
    it("are read once the renewal has failed, not before", async () => {
        const hydrate = vi.spyOn(channelService, "hydrateFromIDB").mockResolvedValue();
        renderHook(() => useChannelServiceBootstrap(null, "user-a", "team-a"));
        expect(hydrate).not.toHaveBeenCalled();

        await act(async () => syncStatus.report("session", false));
        expect(hydrate).toHaveBeenCalledTimes(1);
    });

    it("are not read while a team switch is still clearing the cache", async () => {
        const hydrate = vi.spyOn(channelService, "hydrateFromIDB").mockResolvedValue();
        localStorage.setItem("genos.teamWipePending.v1", "1");
        syncStatus.report("session", false);
        renderHook(() => useChannelServiceBootstrap(null, "user-a", "team-a"));
        expect(hydrate).not.toHaveBeenCalled();
    });
});
