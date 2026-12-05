// A renewed token is handed to the open socket (`rebind_token`) instead of replacing the socket
// (MIP-2781). When the server does not confirm it (an older server has no such event), the socket
// is recreated, as every renewal did before.

import { useEffect, useRef, useState } from "react";
import { Socket } from "socket.io-client";

export const REBIND_ACK_TIMEOUT_MS = 10_000;

// The token each socket was created with, or was last given.
const tokenOf = new WeakMap<Socket, string>();

/** Call where a socket is created. */
export const noteSocketToken = (socket: Socket, token: string): void => {
    tokenOf.set(socket, token);
};

/** Returns a number to key socket creation on: it grows when the socket has to be recreated. */
export const useSocketTokenRebind = (socket: Socket | null, token: string | null): number => {
    const [generation, setGeneration] = useState(0);
    const currentRef = useRef(socket);

    useEffect(() => {
        currentRef.current = socket;
        if (!socket || !token || !tokenOf.has(socket) || tokenOf.get(socket) === token) return;
        tokenOf.set(socket, token);
        // A later automatic reconnect sends the headers held here.
        if (socket.io?.opts) socket.io.opts.extraHeaders = { Authorization: token };
        const recreate = () => {
            if (currentRef.current === socket) setGeneration((g) => g + 1);
        };
        if (!socket.connected) {
            recreate();
            return;
        }
        socket
            .timeout(REBIND_ACK_TIMEOUT_MS)
            .emit("rebind_token", { token }, (error: unknown, ack?: { ok?: boolean }) => {
                if (error || !ack?.ok) recreate();
            });
    }, [socket, token]);

    return generation;
};
