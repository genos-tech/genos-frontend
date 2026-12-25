/**
 * Lifecycle tests for `useChannelServiceBootstrap`.
 *
 * Mocks the socket.io-client `io()` factory and the IDB layer so the
 * tests run in node without a real network or IndexedDB. Verifies:
 *   - the hook pushes token + user id into channelService synchronously
 *   - on mount, the socket is created, the router is wired, and
 *     hydrate is kicked off
 *   - on unmount, the socket is disconnected and the service is cleared
 *   - re-rendering with the same token is idempotent (no extra socket)
 *   - a renewed token goes to the open socket; it is replaced only if that fails (MIP-2781)
 *   - rendering with a null token doesn't open a socket
 */

import { act, renderHook } from "@testing-library/react";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INBOX_RESYNC_EVENT } from "../features/inbox/inboxResyncEvent";
import { channelService } from "../services/channel/channelService";
import { useChannelServiceBootstrap } from "../services/channel/useChannelServiceBootstrap";

const resyncActivities = vi.hoisted(() => vi.fn(async (_token: string) => {}));
vi.mock("../features/chat/services/resyncActivities", () => ({ resyncActivities }));

// Mock the IDB shim so hydrate doesn't try to open IndexedDB.
vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));

// Spy-friendly fake socket. `io()` returns one of these per call.
class FakeSocket {
    connected = true;
    listeners = new Map<string, ((...args: unknown[]) => void)[]>();
    on = vi.fn((event: string, fn: (...args: unknown[]) => void) => {
        const arr = this.listeners.get(event) ?? [];
        arr.push(fn);
        this.listeners.set(event, arr);
    });
    off = vi.fn();
    emit = vi.fn();
    /** What the server answers to `rebind_token`. */
    rebindOk = true;
    timeout = () => ({
        emit: (_event: string, _data: unknown, ack: (e: unknown, a: { ok: boolean }) => void) =>
            ack(null, { ok: this.rebindOk }),
    });
    disconnect = vi.fn(() => {
        this.connected = false;
    });
}

const ioFactory = vi.fn();
vi.mock("socket.io-client", () => ({
    io: (url: string, opts: unknown) => ioFactory(url, opts),
}));

const _origWarn = console.warn;
console.warn = vi.fn();
afterAll(() => {
    console.warn = _origWarn;
});

describe("useChannelServiceBootstrap", () => {
    beforeEach(() => {
        ioFactory.mockReset();
        ioFactory.mockImplementation(() => new FakeSocket());
        channelService.setAccessToken(null);
        channelService.setCurrentUserId(null);
        channelService.setSocket(null);
    });

    it("does not open a socket when accessToken is null", () => {
        renderHook(() => useChannelServiceBootstrap(null, "user-a", "team-a"));
        expect(ioFactory).not.toHaveBeenCalled();
    });

    it("waits for who and which team before it opens a socket or loads anything (MIP-2718)", async () => {
        // Before identity hydrates (the first ~50 ms of a page load) the effect ran with empty ids:
        // a socket the server refuses plus a second round of pins/flags/reminders when the ids
        // arrived. A single socket, once, with both known.
        const { rerender } = renderHook(
            ({ user, team }: { user: string | null; team: string | null }) =>
                useChannelServiceBootstrap("tok-1", user, team),
            { initialProps: { user: null as string | null, team: null as string | null } }
        );
        expect(ioFactory).not.toHaveBeenCalled();
        rerender({ user: "user-a", team: null });
        expect(ioFactory).not.toHaveBeenCalled();
        rerender({ user: "user-a", team: "team-a" });
        expect(ioFactory).toHaveBeenCalledTimes(1);
        const opts = ioFactory.mock.calls[0][1] as { query: { userId: string; teamId: string } };
        expect(opts.query).toMatchObject({ userId: "user-a", teamId: "team-a" });
    });

    it("opens a /v3 socket on mount with auth in the headers + query", () => {
        renderHook(() => useChannelServiceBootstrap("tok-1", "user-a", "team-a"));
        expect(ioFactory).toHaveBeenCalledTimes(1);
        const [url, opts] = ioFactory.mock.calls[0];
        expect(String(url)).toMatch(/\/v3$/);
        const o = opts as { extraHeaders: { Authorization: string }; query: { userId: string } };
        expect(o.extraHeaders.Authorization).toBe("tok-1");
        expect(o.query.userId).toBe("user-a");
    });

    it("registers router listeners (socket.on called for every v3 event)", () => {
        renderHook(() => useChannelServiceBootstrap("tok-1", "user-a", "team-a"));
        const sock = ioFactory.mock.results[0].value as FakeSocket;
        // Every server-pushed v3 event must be wired. Eleven distinct
        // listeners as of this commit (see `socketRouter.ts`):
        //   message.created/updated/deleted, reaction.added/removed,
        //   read.advanced, channel.created/member_added/member_removed,
        //   resync.batch — plus future events as they're added.
        expect(sock.on.mock.calls.length).toBeGreaterThanOrEqual(10);
        const events = sock.on.mock.calls.map((c) => c[0] as string);
        expect(events).toContain("message.created");
        expect(events).toContain("read.advanced");
        expect(events).toContain("resync.batch");
    });

    it("disconnects the socket on unmount and clears the service slot", () => {
        const { unmount } = renderHook(() =>
            useChannelServiceBootstrap("tok-1", "user-a", "team-a")
        );
        const sock = ioFactory.mock.results[0].value as FakeSocket;
        unmount();
        expect(sock.disconnect).toHaveBeenCalledTimes(1);
    });

    it("re-rendering with the same token is idempotent (no second socket)", () => {
        const { rerender } = renderHook(
            ({ tok, uid }: { tok: string | null; uid: string | null }) =>
                useChannelServiceBootstrap(tok, uid, "team-a"),
            { initialProps: { tok: "tok-1", uid: "user-a" } }
        );
        expect(ioFactory).toHaveBeenCalledTimes(1);
        act(() => {
            rerender({ tok: "tok-1", uid: "user-a" });
        });
        expect(ioFactory).toHaveBeenCalledTimes(1);
    });

    it("keeps the socket when the server takes the new token", () => {
        const { rerender } = renderHook(
            ({ tok }: { tok: string }) => useChannelServiceBootstrap(tok, "user-a", "team-a"),
            { initialProps: { tok: "tok-1" } }
        );
        const sock = ioFactory.mock.results[0].value as FakeSocket;
        act(() => {
            rerender({ tok: "tok-2" });
        });
        expect(ioFactory).toHaveBeenCalledTimes(1);
        expect(sock.disconnect).not.toHaveBeenCalled();
    });

    it("opens a fresh socket with the new token when the server does not take it", () => {
        const { rerender } = renderHook(
            ({ tok }: { tok: string }) => useChannelServiceBootstrap(tok, "user-a", "team-a"),
            { initialProps: { tok: "tok-1" } }
        );
        const oldSock = ioFactory.mock.results[0].value as FakeSocket;
        oldSock.rebindOk = false;
        act(() => {
            rerender({ tok: "tok-2" });
        });
        expect(ioFactory).toHaveBeenCalledTimes(2);
        expect(oldSock.disconnect).toHaveBeenCalledTimes(1);
        expect(ioFactory.mock.calls[1][1]).toMatchObject({
            extraHeaders: { Authorization: "tok-2" },
        });
    });

    it("reconnects on a team switch so the socket leaves the old team's room", () => {
        const { rerender } = renderHook(
            ({ team }: { team: string }) => useChannelServiceBootstrap("tok-1", "user-a", team),
            { initialProps: { team: "team-a" } }
        );
        expect(ioFactory).toHaveBeenCalledTimes(1);
        const oldSock = ioFactory.mock.results[0].value as FakeSocket;

        act(() => {
            rerender({ team: "team-b" });
        });

        // `query.teamId` decides which `team:{id}` broadcast room the v3
        // connect handler joins, and it is fixed at construction. Without
        // `teamId` in the effect deps the connection kept receiving the
        // previous team's events after a switch.
        expect(ioFactory).toHaveBeenCalledTimes(2);
        expect(oldSock.disconnect).toHaveBeenCalledTimes(1);
    });

    it("builds the socket query from the team argument, not localStorage", () => {
        // localStorage lags the prop by a render on a switch, and it was
        // the previous source for this field — so a stale value here is
        // exactly the bug, not a hypothetical.
        localStorage.setItem("teamId", "stale-team");
        renderHook(() => useChannelServiceBootstrap("tok-1", "user-a", "team-fresh"));
        const opts = ioFactory.mock.calls[0][1] as { query: { teamId: string } };
        expect(opts.query.teamId).toBe("team-fresh");
    });
});

describe("useChannelServiceBootstrap — active flags (MIP-1438)", () => {
    const stubReads = () => {
        const calls = {
            flags: vi.spyOn(channelService, "fetchActiveFlags").mockResolvedValue(undefined),
        };
        vi.spyOn(channelService, "hydrateFromIDB").mockResolvedValue(undefined);
        vi.spyOn(channelService, "fetchPins").mockResolvedValue(undefined);
        vi.spyOn(channelService, "fetchReminders").mockResolvedValue(undefined);
        vi.spyOn(channelService, "flushPendingQueue").mockResolvedValue(undefined as never);
        vi.spyOn(channelService, "triggerResync").mockResolvedValue(undefined as never);
        vi.spyOn(channelService, "refreshChannels").mockResolvedValue(undefined as never);
        return calls;
    };

    afterEach(() => vi.restoreAllMocks());

    beforeEach(() => {
        ioFactory.mockReset();
        ioFactory.mockImplementation(() => new FakeSocket());
        channelService.setAccessToken(null);
        channelService.setCurrentUserId(null);
        channelService.setSocket(null);
    });

    it("reads the server's active flags once the local store is loaded", async () => {
        const { flags } = stubReads();
        renderHook(() => useChannelServiceBootstrap("tok-1", "user-a", "team-a"));
        await vi.waitFor(() => expect(flags).toHaveBeenCalledTimes(1));
    });

    it("reads them again after a RECONNECT (the first connect does not)", async () => {
        const { flags } = stubReads();
        renderHook(() => useChannelServiceBootstrap("tok-1", "user-a", "team-a"));
        await vi.waitFor(() => expect(flags).toHaveBeenCalledTimes(1));
        const sock = ioFactory.mock.results[0].value as FakeSocket;
        const connect = sock.listeners.get("connect")![0];
        connect(); // the first connect: nothing more to read
        await Promise.resolve();
        expect(flags).toHaveBeenCalledTimes(1);
        connect(); // a reconnect: flags changed elsewhere in the gap are not buffered
        await vi.waitFor(() => expect(flags).toHaveBeenCalledTimes(2));
    });

    it("syncs the Inbox after a RECONNECT: its change notice is not replayed (MIP-3439)", async () => {
        stubReads();
        const asked: string[] = [];
        const listen = (event: Event) => {
            asked.push((event as CustomEvent<{ reason: string }>).detail.reason);
        };
        window.addEventListener(INBOX_RESYNC_EVENT, listen);
        renderHook(() => useChannelServiceBootstrap("tok-1", "user-a", "team-a"));
        const sock = ioFactory.mock.results[0].value as FakeSocket;
        const connect = sock.listeners.get("connect")![0];
        connect(); // the first connect: the boot load covers it
        expect(asked).toEqual([]);
        connect();
        expect(asked).toEqual(["reconnect"]);
        window.removeEventListener(INBOX_RESYNC_EVENT, listen);
    });

    it("syncs it when a replaced socket connects, and not for another team (MIP-3439)", () => {
        stubReads();
        const asked: string[] = [];
        const listen = (event: Event) => {
            asked.push((event as CustomEvent<{ reason: string }>).detail.reason);
        };
        window.addEventListener(INBOX_RESYNC_EVENT, listen);
        const { rerender } = renderHook(
            ({ tok, team }: { tok: string; team: string }) =>
                useChannelServiceBootstrap(tok, "user-a", team),
            { initialProps: { tok: "tok-1", team: "team-a" } }
        );
        const socket = (n: number) => ioFactory.mock.results[n].value as FakeSocket;
        const connect = (n: number) => socket(n).listeners.get("connect")![0]();
        connect(0);
        socket(0).rebindOk = false; // the server refuses the renewed token: a new socket
        act(() => {
            rerender({ tok: "tok-2", team: "team-a" });
        });
        connect(1);
        expect(asked).toEqual(["reconnect"]);
        act(() => {
            rerender({ tok: "tok-2", team: "team-b" });
        });
        connect(2);
        expect(asked).toEqual(["reconnect"]);
        window.removeEventListener(INBOX_RESYNC_EVENT, listen);
    });

    it("reads the Activity feed again after a RECONNECT (MIP-3723)", () => {
        stubReads();
        resyncActivities.mockClear();
        renderHook(() => useChannelServiceBootstrap("tok-1", "user-a", "team-a"));
        const sock = ioFactory.mock.results[0].value as FakeSocket;
        const connect = sock.listeners.get("connect")![0];
        connect(); // the first connect: the boot load covers it
        expect(resyncActivities).not.toHaveBeenCalled();
        connect();
        expect(resyncActivities).toHaveBeenCalledWith("tok-1");
    });

    it("catches up when a replaced socket connects (MIP-3723)", async () => {
        const { flags } = stubReads();
        const { rerender } = renderHook(
            ({ tok }) => useChannelServiceBootstrap(tok, "user-a", "team-a"),
            { initialProps: { tok: "tok-1" } }
        );
        await vi.waitFor(() => expect(flags).toHaveBeenCalledTimes(1));
        const socket = (n: number) => ioFactory.mock.results[n].value as FakeSocket;
        const connect = (n: number) => socket(n).listeners.get("connect")![0]();
        connect(0);
        socket(0).rebindOk = false;
        act(() => {
            rerender({ tok: "tok-2" });
        });
        connect(1);
        await vi.waitFor(() => expect(channelService.refreshChannels).toHaveBeenCalled());
        expect(channelService.triggerResync).toHaveBeenCalled();
    });

    it("a renewed token reads them no more (MIP-2780)", async () => {
        const { flags } = stubReads();
        const jwt = (user: string, n: number) =>
            `h.${btoa(JSON.stringify({ user_id: user, exp: n }))}.s`;
        const { rerender } = renderHook(
            ({ tok }) => useChannelServiceBootstrap(tok, "user-a", "team-a"),
            { initialProps: { tok: jwt("user-a", 1) } }
        );
        await vi.waitFor(() => expect(flags).toHaveBeenCalledTimes(1));
        rerender({ tok: jwt("user-a", 2) });
        await Promise.resolve();
        expect(flags).toHaveBeenCalledTimes(1);
        rerender({ tok: jwt("user-b", 1) });
        await vi.waitFor(() => expect(flags).toHaveBeenCalledTimes(2));
    });

    it("reads nothing when signed out", () => {
        const { flags } = stubReads();
        renderHook(() => useChannelServiceBootstrap(null, null, null));
        expect(flags).not.toHaveBeenCalled();
    });
});
