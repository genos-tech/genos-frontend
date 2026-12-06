// socket.io does not reconnect by itself after the server refuses a connect. genos-sockets
// refuses with `data.retry` when the API was too slow or failing to check the token, and the
// tab asks again later (MIP-2883). A refusal without it (a bad token) is left alone.

import type { Socket } from "socket.io-client";

export const CONNECT_RETRY_BASE_MS = 5_000;
export const CONNECT_RETRY_MAX_MS = 60_000;
export const CONNECT_RETRY_ATTEMPTS = 100;

type Refusal = Error & { data?: { retry?: unknown } };

const stops = new WeakMap<Socket, () => void>();

/** Call once where a socket is created. */
export const retryRefusedConnect = (socket: Socket): void => {
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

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
    };

    socket.on("connect_error", onRefused);
    socket.on("connect", onConnected);
    stops.set(socket, () => {
        clearTimeout(timer);
        socket.off("connect_error", onRefused);
        socket.off("connect", onConnected);
    });
};

/** Call before a socket is thrown away, or a pending retry would open it again. */
export const stopConnectRetry = (socket: Socket): void => {
    stops.get(socket)?.();
    stops.delete(socket);
};
