import { Socket } from "socket.io-client";

/** How long a join request waits for the server before it counts as not sent. */
export const JOIN_ANSWER_TIMEOUT_MS = 15_000;

export type JoinRequestEvent = "join_team_request" | "join_project_request" | "join_gm_request";

/**
 * Send a request to join a team, project or group chat, and report how it went (MIP-3476).
 *
 * The server acknowledges a request it filed. It refuses one with `request_error` (without an
 * `itemId`, which belongs to an inbox card) or `auth_error`. When neither comes, the wait ends
 * after `JOIN_ANSWER_TIMEOUT_MS`.
 *
 * While disconnected nothing is emitted: socket.io would queue the request and send it after the
 * person had been told it failed.
 *
 * genos-sockets files the requester's "request sent" notice itself, so the caller files none
 * (MIP-3480).
 */
export const sendJoinRequest = (
    socket: Socket,
    event: JoinRequestEvent,
    payload: Record<string, unknown>
): Promise<"sent" | "failed"> =>
    new Promise((resolve) => {
        if (!socket.connected) {
            resolve("failed");
            return;
        }
        const settle = (result: "sent" | "failed") => {
            clearTimeout(timer);
            socket.off("request_error", onRequestError);
            socket.off("auth_error", onAuthError);
            resolve(result);
        };
        const onAuthError = () => settle("failed");
        const onRequestError = (data?: { itemId?: number }) => {
            if (data?.itemId === undefined) settle("failed");
        };
        const timer = setTimeout(() => settle("failed"), JOIN_ANSWER_TIMEOUT_MS);
        socket.on("request_error", onRequestError);
        socket.on("auth_error", onAuthError);
        // An acknowledgement that follows `auth_error` finds the promise already settled.
        socket.emit(event, payload, () => settle("sent"));
    });
