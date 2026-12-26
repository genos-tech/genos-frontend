/**
 * MIP-3711: a chat met while connected joins its room with `channel.subscribe`. A
 * `BACKEND_ERROR` is asked again, a few times with a growing delay; anything else is not.
 */
import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BACKEND_RETRY_DELAYS_MS } from "../services/channel/backendRetry";
import { ChannelService } from "../services/channel/channelService";
import { ChannelKind, type Channel } from "../types/channel";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));

const channel = (id = "ch-1"): Channel => ({
    id,
    kind: ChannelKind.GM,
    title: "Test",
    profileImageUrl: "",
    projectId: null,
    ownerId: null,
    isPrivate: false,
    latestMessage: null,
    unreadCount: 0,
    tsCreated: "2026-01-01T00:00:00Z",
    tsUpdated: "2026-01-01T00:00:00Z",
    legacyChatId: null,
});
const me = { userId: "me", userName: "Me" } as never;

/** A connected socket that answers `channel.subscribe` with the codes given, then with ok. */
const fakeSocket = (...codes: string[]) => {
    const subscribed: string[] = [];
    const socket = {
        connected: true,
        emit: (event: string, payload: { channel_id: string }, ack: (a: unknown) => void) => {
            if (event !== "channel.subscribe") return ack({ ok: true, data: undefined });
            subscribed.push(payload.channel_id);
            const code = codes.shift();
            ack(code ? { ok: false, code, message: code } : { ok: true, data: undefined });
        },
    };
    return { socket, subscribed };
};
const always = (code: string) => Array<string>(20).fill(code);

let svc: ChannelService;
let synced: string[];
const service = (...codes: string[]) => {
    const fake = fakeSocket(...codes);
    svc.setSocket(fake.socket as unknown as Socket);
    return fake;
};
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const ALL_DELAYS = BACKEND_RETRY_DELAYS_MS.reduce((a, b) => a + b, 0);

beforeEach(() => {
    vi.useFakeTimers();
    // The middle of the spread: each wait is exactly its listed delay.
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    svc = new ChannelService();
    svc.setCurrentUserId("me");
    synced = [];
    vi.spyOn(svc, "syncChannel").mockImplementation(async (id) => {
        synced.push(id);
    });
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

// The three ways a chat this client did not have arrives.
describe.each([
    ["channel.created", () => svc.handleChannelCreated(channel())],
    ["a chat list", () => svc.ingestChannels([channel()])],
    [
        "being added as a member",
        () => svc.handleChannelMemberAdded({ channelId: "ch-1", member: me } as never),
    ],
])("a chat met through %s", (_, arrive) => {
    it("is joined again after a BACKEND_ERROR, later each time, and then caught up", async () => {
        const { subscribed } = service("BACKEND_ERROR", "BACKEND_ERROR");
        arrive();
        await wait(0);
        expect(subscribed).toEqual(["ch-1"]);
        await wait(BACKEND_RETRY_DELAYS_MS[0] - 1);
        expect(subscribed).toHaveLength(1);
        await wait(1);
        expect(subscribed).toHaveLength(2);
        expect(synced).toEqual([]);
        await wait(BACKEND_RETRY_DELAYS_MS[1]);
        expect(subscribed).toHaveLength(3);
        // What was sent before the room was joined.
        expect(synced).toEqual(["ch-1"]);
        await wait(ALL_DELAYS);
        expect(subscribed).toHaveLength(3);
    });

    it("is not asked about again after a FORBIDDEN", async () => {
        const { subscribed } = service(...always("FORBIDDEN"));
        arrive();
        await wait(ALL_DELAYS);
        expect(subscribed).toHaveLength(1);
    });
});

describe("the retries of one chat", () => {
    it("stop after the last delay", async () => {
        const { subscribed } = service(...always("BACKEND_ERROR"));
        svc.handleChannelCreated(channel());
        await wait(ALL_DELAYS * 2);
        expect(subscribed).toHaveLength(1 + BACKEND_RETRY_DELAYS_MS.length);
    });

    it("are one chain, however often the chat arrives", async () => {
        const { subscribed } = service(...always("BACKEND_ERROR"));
        svc.handleChannelCreated(channel());
        svc.handleChannelMemberAdded({ channelId: "ch-1", member: me } as never);
        await wait(ALL_DELAYS * 2);
        expect(subscribed).toHaveLength(2 + BACKEND_RETRY_DELAYS_MS.length);
    });

    it("stop when the member is removed", async () => {
        const { subscribed } = service(...always("BACKEND_ERROR"));
        svc.handleChannelCreated(channel());
        await wait(0);
        svc.handleChannelMemberRemoved({
            channelId: "ch-1",
            channelKind: ChannelKind.GM,
            userId: "me",
        } as never);
        await wait(ALL_DELAYS);
        expect(subscribed).toHaveLength(1);
    });

    it("stop on a switch of account or team", async () => {
        for (const leave of [
            () => svc.setCurrentUserId("someone-else"),
            () => svc.setCurrentTeamId("team-2"),
        ]) {
            svc = new ChannelService();
            svc.setCurrentUserId("me");
            svc.setCurrentTeamId("team-1");
            const { subscribed } = service(...always("BACKEND_ERROR"));
            svc.handleChannelCreated(channel());
            await wait(0);
            leave();
            await wait(ALL_DELAYS);
            expect(subscribed).toHaveLength(1);
        }
    });

    it("stop while offline: the next connect joins every room", async () => {
        const { socket, subscribed } = service(...always("BACKEND_ERROR"));
        svc.handleChannelCreated(channel());
        await wait(0);
        socket.connected = false;
        await wait(BACKEND_RETRY_DELAYS_MS[0]);
        socket.connected = true;
        await wait(ALL_DELAYS);
        expect(subscribed).toHaveLength(1);
        expect(synced).toEqual([]);
    });
});
