import { AxiosError } from "axios";

import { authApi } from "../../services/api";
import { v3ApiBaseURL } from "../../services/v3Api";
import type { JoinAnswer, LiveHuddle, RefusalCode } from "./types";

/** A join the server refused, or that never reached it. */
export class HuddleRefused extends Error {
    constructor(
        readonly code: RefusalCode,
        /** With `huddle_full`: how many fit. */
        readonly maxParticipants?: number
    ) {
        super(code);
        this.name = "HuddleRefused";
    }
}

const SERVER_CODES: ReadonlySet<string> = new Set<RefusalCode>([
    "huddle_full",
    "huddles_unavailable",
    "huddle_minutes_used",
    "huddle_total_minutes_used",
    "huddle_ended",
    "huddle_demo",
    "self_chat",
    "archived",
]);

const asRefusal = (error: unknown): HuddleRefused => {
    const response = (
        error as AxiosError<{ code?: string; maxParticipants?: number; monthlyMinutes?: number }>
    )?.response;
    if (!response) return new HuddleRefused("unreachable");
    const { code, maxParticipants, monthlyMinutes } = response.data ?? {};
    if (code === "huddle_minutes_used" && monthlyMinutes === 0) {
        return new HuddleRefused("huddle_not_in_plan");
    }
    if (code && SERVER_CODES.has(code)) {
        return new HuddleRefused(code as RefusalCode, maxParticipants);
    }
    if (response.status === 404) return new HuddleRefused("not_in_chat");
    if (response.status === 429) return new HuddleRefused("too_many_tries");
    if (response.status >= 502) return new HuddleRefused("unreachable");
    return new HuddleRefused("failed");
};

const client = (accessToken: string | null) => {
    const api = authApi(accessToken);
    if (!api) throw new HuddleRefused("failed");
    return api;
};

/**
 * The huddles running in my chats, in all my teams. `"off"`: this server has no huddles. It is the
 * app's only sign that they are on, so a server that has them off never shows a headset (MIP-3532).
 */
export const fetchLiveHuddles = async (
    accessToken: string | null
): Promise<LiveHuddle[] | "off"> => {
    try {
        const { data } = await client(accessToken).get<{ huddles: LiveHuddle[] }>(
            `${v3ApiBaseURL()}/api/v3/huddles/live/`,
            { suppressErrorToast: true }
        );
        return data.huddles;
    } catch (error) {
        if ((error as AxiosError)?.response?.status === 404) return "off";
        throw error;
    }
};

/** Longer than this and the person is told that "Stay" did not work. */
const STAY_TIMEOUT_MS = 15_000;

/**
 * "Stay": the server's ten minutes alone start again (MIP-3704). Throws when it did not take it,
 * also on a server that has no such route yet.
 */
export const requestStay = async (accessToken: string | null, huddleId: string): Promise<void> => {
    await client(accessToken).post(
        `${v3ApiBaseURL()}/api/v3/huddles/${huddleId}/stay/`,
        {},
        { suppressErrorToast: true, timeout: STAY_TIMEOUT_MS }
    );
};

/** Starts the chat's huddle, or joins the one that runs. Throws `HuddleRefused`. */
export const requestJoin = async (
    accessToken: string | null,
    channelId: string
): Promise<JoinAnswer> => {
    try {
        const { data } = await client(accessToken).post<JoinAnswer>(
            `${v3ApiBaseURL()}/api/v3/channels/${channelId}/huddle/join/`,
            {},
            { suppressErrorToast: true }
        );
        return data;
    } catch (error) {
        throw error instanceof HuddleRefused ? error : asRefusal(error);
    }
};
