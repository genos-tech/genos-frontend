// "Not the same" on two tasks a tidy report paired (MIP-4097), and its Undo.
//
// The answer is about the two tasks, for everyone in the project, and changes neither of them. The
// state lives here by pair, not in a row: Virtuoso unmounts a row that scrolls away, and the same
// pair can stand in two reports. Optimistic, as the other answers of a report (`answerTask`).

import { authApi } from "../../../services/api";

export type NotSamePhase = "saving" | "saved" | "undoing" | "failed" | "undo-failed" | "gone";

const phases = new Map<string, NotSamePhase>();
const listeners = new Set<() => void>();

/** One key per member and pair, whichever of the two is named first: what one member was answered
 *  is not shown to the next who signs in. */
export const pairKey = (userId: string, a: number, b: number): string =>
    `${userId}|${Math.min(a, b)}|${Math.max(a, b)}`;

export const subscribeNotSame = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const getNotSame = (key: string): NotSamePhase | undefined => phases.get(key);

const set = (key: string, phase: NotSamePhase | null) => {
    if (phase === null) phases.delete(key);
    else phases.set(key, phase);
    for (const listener of [...listeners]) listener();
};

/** Forget everything (a test). */
export const resetNotSame = () => {
    for (const key of [...phases.keys()]) set(key, null);
};

const isGone = (error: unknown): boolean =>
    (error as { response?: { status?: number } } | null)?.response?.status === 404;

const send = async (
    accessToken: string | null,
    method: "post" | "delete",
    a: number,
    b: number
): Promise<"ok" | "gone" | "failed"> => {
    const api = authApi(accessToken);
    if (!api) return "failed";
    try {
        await api.request({ method, url: `/task/${a}/not-same/${b}/` });
        return "ok";
    } catch (error) {
        return isGone(error) ? "gone" : "failed";
    }
};

export const sayNotSame = async (
    accessToken: string | null,
    userId: string,
    a: number,
    b: number
) => {
    const key = pairKey(userId, a, b);
    const now = phases.get(key);
    if (now !== undefined && now !== "failed") return; // a double tap sends once
    set(key, "saving");
    const res = await send(accessToken, "post", a, b);
    set(key, res === "ok" ? "saved" : res);
};

export const undoNotSame = async (
    accessToken: string | null,
    userId: string,
    a: number,
    b: number
) => {
    const key = pairKey(userId, a, b);
    const now = phases.get(key);
    if (now !== "saved" && now !== "undo-failed") return;
    set(key, "undoing");
    const res = await send(accessToken, "delete", a, b);
    set(key, res === "ok" ? null : res === "gone" ? "gone" : "undo-failed");
};
