// socket.io does not reconnect by itself after the server refuses a connect. genos-sockets
// refuses with `data.retry` when the API was too slow or failing to check the token, and the
// tab asks again later (MIP-2883). A refusal without it (a bad token) is left alone.
//
// Nor does it reconnect after the server closes an open connection, which genos-sockets does for
// every tab of a person when their other sessions are ended (MIP-3093). The tab that is still
// signed in connects again; a signed-out one is refused. A few tries, in case the server closes
// each new connection at once.

import type { Socket } from "socket.io-client";

export const CONNECT_RETRY_BASE_MS = 5_000;
export const CONNECT_RETRY_MAX_MS = 60_000;
export const CONNECT_RETRY_ATTEMPTS = 100;
export const SERVER_CLOSE_ATTEMPTS = 3;
// A connection that lasted this long starts the count of server closes afresh.
export const SERVER_CLOSE_SETTLED_MS = 60_000;

type Refusal = Error & { data?: { retry?: unknown } };

const stops = new WeakMap<Socket, () => void>();

/** Call once where a socket is created. */
export const retryRefusedConnect = (socket: Socket): void => {
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closes = 0;
    let connectedAt: number | undefined;

    const onRefused = (error: Refusal) => {
        // `active` means socket.io is retrying on its own (the server could not be reached).
        if (error?.data?.retry !== true || socket.active) return;
        if (attempt >= CONNECT_RETRY_ATTEMPTS) return;
        // Doubling, each wait spread over 0.5x to 1.5x so refused tabs do not come back at once.
        const delay = Math.min(CONNECT_RETRY_BASE_MS * 2 ** attempt, CONNECT_RETRY_MAX_MS);
        attempt += 1;
        clearTimeout(timer);
        timer = setTimeout(() => socket.connect(), delay * (0.5 + Math.random()));
    };
    const onConnected = () => {
        attempt = 0;
        connectedAt = Date.now();
    };
    const onClosed = (reason: string) => {
        if (reason !== "io server disconnect") return;
        if (connectedAt !== undefined && Date.now() - connectedAt >= SERVER_CLOSE_SETTLED_MS) {
            closes = 0;
        }
        connectedAt = undefined;
        if (closes >= SERVER_CLOSE_ATTEMPTS) return;
        closes += 1;
        clearTimeout(timer);
        timer = setTimeout(() => socket.connect(), CONNECT_RETRY_BASE_MS * (0.5 + Math.random()));
    };

    socket.on("connect_error", onRefused);
    socket.on("connect", onConnected);
    socket.on("disconnect", onClosed);
    stops.set(socket, () => {
        clearTimeout(timer);
        socket.off("connect_error", onRefused);
        socket.off("connect", onConnected);
        socket.off("disconnect", onClosed);
    });
};

/** Call before a socket is thrown away, or a pending retry would open it again. */
export const stopConnectRetry = (socket: Socket): void => {
    stops.get(socket)?.();
    stops.delete(socket);
};
