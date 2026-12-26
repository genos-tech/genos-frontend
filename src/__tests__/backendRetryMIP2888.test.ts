// A reconnect resync the server could not serve is asked again later (MIP-2888).

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BACKEND_RETRY_DELAYS_MS, retryOnBackendError } from "../services/channel/backendRetry";
import { channelService, ChannelServiceError } from "../services/channel/channelService";
import { useChannelServiceBootstrap } from "../services/channel/useChannelServiceBootstrap";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));

class FakeSocket {
    connected = true;
    listeners = new Map<string, ((...args: unknown[]) => void)[]>();
    on(event: string, fn: (...args: unknown[]) => void) {
        this.listeners.set(event, [...(this.listeners.get(event) ?? []), fn]);
    }
    off() {}
    emit() {}
    disconnect() {}
    fire(event: string) {
        this.listeners.get(event)?.forEach((fn) => fn());
    }
}

const sockets: FakeSocket[] = [];
vi.mock("socket.io-client", () => ({
    io: () => {
        sockets.push(new FakeSocket());
        return sockets[sockets.length - 1];
    },
}));

const unavailable = () => new ChannelServiceError("BACKEND_ERROR", "Read timed out.");
const LONG = 10 * 60_000;

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.5); // delay exactly as listed
    sockets.length = 0;
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("retryOnBackendError", () => {
    it("asks again after the first delay and reports success once", async () => {
        const run = vi.fn().mockResolvedValue(1);
        const onSuccess = vi.fn();
        retryOnBackendError(unavailable(), run, onSuccess);

        await vi.advanceTimersByTimeAsync(BACKEND_RETRY_DELAYS_MS[0] - 1);
        expect(run).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(LONG);
        expect(run).toHaveBeenCalledTimes(1);
        expect(onSuccess).toHaveBeenCalledTimes(1);
    });

    it("stops when the delays run out", async () => {
        const run = vi.fn().mockRejectedValue(unavailable());
        const onSuccess = vi.fn();
        retryOnBackendError(unavailable(), run, onSuccess);

        await vi.advanceTimersByTimeAsync(LONG);
        expect(run).toHaveBeenCalledTimes(BACKEND_RETRY_DELAYS_MS.length);
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it("does not retry another kind of failure, or after a cancel", async () => {
        const run = vi.fn().mockResolvedValue(1);
        retryOnBackendError(new ChannelServiceError("VALIDATION_FAILED", "no"), run, vi.fn());
        retryOnBackendError(new Error("boom"), run, vi.fn());
        retryOnBackendError(new ChannelServiceError("TIMEOUT", "no ack"), run, vi.fn());
        retryOnBackendError(unavailable(), run, vi.fn())();

        await vi.advanceTimersByTimeAsync(LONG);
        expect(run).not.toHaveBeenCalled();
    });
});

describe("useChannelServiceBootstrap reconnect", () => {
    const reconnect = async () => {
        const hook = renderHook(() => useChannelServiceBootstrap("tok", "user-a", "team-a"));
        const sock = sockets[0];
        await act(async () => {
            sock.fire("connect");
            sock.fire("connect");
            await vi.advanceTimersByTimeAsync(0);
        });
        return { hook, sock };
    };

    beforeEach(() => {
        vi.spyOn(channelService, "flushPendingQueue").mockResolvedValue(undefined as never);
        vi.spyOn(channelService, "refreshChannels").mockResolvedValue(undefined as never);
        vi.spyOn(channelService, "fetchActiveFlags").mockResolvedValue(undefined as never);
        vi.spyOn(channelService, "refreshMessagePins").mockImplementation(() => undefined);
    });

    it("asks for the resync again when the server could not serve it", async () => {
        const resync = vi
            .spyOn(channelService, "triggerResync")
            .mockRejectedValueOnce(unavailable())
            .mockResolvedValue(0);
        const { hook } = await reconnect();
        expect(resync).toHaveBeenCalledTimes(1);

        await act(() => vi.advanceTimersByTimeAsync(LONG));
        expect(resync).toHaveBeenCalledTimes(2);
        hook.unmount();
    });

    it("drops the retry when the connection goes away", async () => {
        const resync = vi.spyOn(channelService, "triggerResync").mockRejectedValue(unavailable());
        const { hook, sock } = await reconnect();
        sock.fire("disconnect");

        await act(() => vi.advanceTimersByTimeAsync(LONG));
        expect(resync).toHaveBeenCalledTimes(1);
        hook.unmount();
    });
});
