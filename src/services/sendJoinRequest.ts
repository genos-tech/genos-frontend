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
 * `onSent` runs on the acknowledgement, also one that arrives after the wait ended or after a
 * `request_error` (a refused request gets none, so that error was about something else). It does
 * not run on the acknowledgement that follows `auth_error`.
 */
export const sendJoinRequest = (
    socket: Socket,
    event: JoinRequestEvent,
    payload: Record<string, unknown>,
    onSent?: () => unknown
): Promise<"sent" | "failed"> =>
    new Promise((resolve) => {
        if (!socket.connected) {
            resolve("failed");
            return;
        }
        let signedOut = false;
        const settle = (result: "sent" | "failed") => {
            clearTimeout(timer);
            socket.off("request_error", onRequestError);
            socket.off("auth_error", onAuthError);
            resolve(result);
        };
        const onAuthError = () => {
            signedOut = true;
            settle("failed");
        };
        const onRequestError = (data?: { itemId?: number }) => {
            if (data?.itemId === undefined) settle("failed");
        };
        const timer = setTimeout(() => settle("failed"), JOIN_ANSWER_TIMEOUT_MS);
        socket.on("request_error", onRequestError);
        socket.on("auth_error", onAuthError);
        socket.emit(event, payload, () => {
            if (signedOut) return;
            settle("sent");
            void (async () => onSent?.())().catch((error) => console.error(error));
        });
    });
