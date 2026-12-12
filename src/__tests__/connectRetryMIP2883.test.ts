// A connect the server refuses with `data.retry` is tried again; a real refusal is not (MIP-2883).

import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    CONNECT_RETRY_ATTEMPTS,
    CONNECT_RETRY_BASE_MS,
    CONNECT_RETRY_MAX_MS,
    retryRefusedConnect,
    SERVER_CLOSE_ATTEMPTS,
    SERVER_CLOSE_SETTLED_MS,
    stopConnectRetry,
} from "../services/connectRetry";

const busy = () => Object.assign(new Error("busy"), { data: { retry: true } });

const fakeSocket = () => {
    const listeners = new Map<string, Set<(arg?: unknown) => void>>();
    const fake = {
        active: false,
        connect: vi.fn(),
        on: (event: string, fn: (arg?: unknown) => void) => {
            listeners.set(event, (listeners.get(event) ?? new Set()).add(fn));
        },
        off: (event: string, fn: (arg?: unknown) => void) => {
            listeners.get(event)?.delete(fn);
        },
        fire: (event: string, arg?: unknown) => listeners.get(event)?.forEach((fn) => fn(arg)),
    };
    retryRefusedConnect(fake as unknown as Socket);
    return fake;
};

describe("retryRefusedConnect", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(Math, "random").mockReturnValue(0.5); // delay exactly the base value
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("connects again with a wait that doubles up to the cap, and resets once connected", () => {
        const socket = fakeSocket();
        const waits = [1, 2, 4, 8, 12, 12].map((n) => n * CONNECT_RETRY_BASE_MS);
        expect(waits[waits.length - 1]).toBe(CONNECT_RETRY_MAX_MS);
        waits.forEach((wait, i) => {
            socket.fire("connect_error", busy());
            vi.advanceTimersByTime(wait - 1);
            expect(socket.connect).toHaveBeenCalledTimes(i);
            vi.advanceTimersByTime(1);
            expect(socket.connect).toHaveBeenCalledTimes(i + 1);
        });

        socket.fire("connect");
        socket.fire("connect_error", busy());
        vi.advanceTimersByTime(CONNECT_RETRY_BASE_MS);
        expect(socket.connect).toHaveBeenCalledTimes(waits.length + 1);
    });

    it("leaves a refusal without retry, and one socket.io is already retrying, alone", () => {
        const socket = fakeSocket();
        socket.fire("connect_error", new Error("bad token"));
        socket.active = true;
        socket.fire("connect_error", busy());
        vi.runAllTimers();
        expect(socket.connect).not.toHaveBeenCalled();
    });

    it("gives up after the attempt limit", () => {
        const socket = fakeSocket();
        for (let i = 0; i < CONNECT_RETRY_ATTEMPTS + 5; i += 1) {
            socket.fire("connect_error", busy());
            vi.runAllTimers();
        }
        expect(socket.connect).toHaveBeenCalledTimes(CONNECT_RETRY_ATTEMPTS);
    });

    it("never reopens a socket that was thrown away", () => {
        const socket = fakeSocket();
        socket.fire("connect_error", busy());
        stopConnectRetry(socket as unknown as Socket);
        socket.fire("connect_error", busy());
        vi.runAllTimers();
        expect(socket.connect).not.toHaveBeenCalled();
    });
});

describe("a connection the server closed", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(Math, "random").mockReturnValue(0.5);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    const close = (socket: ReturnType<typeof fakeSocket>) => {
        socket.fire("disconnect", "io server disconnect");
        vi.advanceTimersByTime(CONNECT_RETRY_BASE_MS * 2);
    };

    it("is opened again, so a session that is still signed in keeps live updates", () => {
        const socket = fakeSocket();
        socket.fire("connect");
        close(socket);
        expect(socket.connect).toHaveBeenCalledTimes(1);
    });

    it("leaves a close socket.io handles itself, and one we asked for, alone", () => {
        const socket = fakeSocket();
        for (const reason of ["transport close", "ping timeout", "io client disconnect"]) {
            socket.fire("disconnect", reason);
        }
        vi.runAllTimers();
        expect(socket.connect).not.toHaveBeenCalled();
    });

    it("stops after a few closes in a row, even when each connect succeeds first", () => {
        const socket = fakeSocket();
        for (let i = 0; i < SERVER_CLOSE_ATTEMPTS + 3; i += 1) {
            socket.fire("connect");
            close(socket);
        }
        expect(socket.connect).toHaveBeenCalledTimes(SERVER_CLOSE_ATTEMPTS);
    });

    it("counts afresh after a connection that lasted", () => {
        const socket = fakeSocket();
        for (let i = 0; i < SERVER_CLOSE_ATTEMPTS + 3; i += 1) {
            socket.fire("connect");
            vi.advanceTimersByTime(SERVER_CLOSE_SETTLED_MS);
            close(socket);
        }
        expect(socket.connect).toHaveBeenCalledTimes(SERVER_CLOSE_ATTEMPTS + 3);
    });

    it("stays closed once the socket is thrown away", () => {
        const socket = fakeSocket();
        socket.fire("disconnect", "io server disconnect");
        stopConnectRetry(socket as unknown as Socket);
        vi.runAllTimers();
        expect(socket.connect).not.toHaveBeenCalled();
    });
});
