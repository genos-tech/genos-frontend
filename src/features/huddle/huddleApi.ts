import { AxiosError } from "axios";

import { authApi } from "../../services/api";
import { v3ApiBaseURL } from "../../services/v3Api";
import { getDeviceId } from "../../utils/deviceId";
import type { JoinAnswer, LiveList, RefusalCode } from "./types";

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
        error as AxiosError<{
            code?: string;
            maxParticipants?: number;
            monthlyMinutes?: number;
            needsPlan?: string;
            minutesOf?: "you" | "starter";
        }>
    )?.response;
    if (!response) return new HuddleRefused("unreachable");
    const { code, maxParticipants, monthlyMinutes, needsPlan, minutesOf } = response.data ?? {};
    if (code === "huddle_minutes_used" && monthlyMinutes === 0) {
        return new HuddleRefused(needsPlan ? "huddle_needs_plan" : "huddle_not_in_plan");
    }
    if (code === "huddle_total_minutes_used" && minutesOf) {
        return new HuddleRefused(
            minutesOf === "you" ? "huddle_my_minutes_used" : "huddle_starter_minutes_used"
        );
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
export const fetchLiveHuddles = async (accessToken: string | null): Promise<LiveList | "off"> => {
    try {
        const { data } = await client(accessToken).get<Partial<LiveList>>(
            `${v3ApiBaseURL()}/api/v3/huddles/live/`,
            { suppressErrorToast: true }
        );
        // A server from before the ringing sends `huddles` alone.
        return {
            huddles: data.huddles ?? [],
            missed: data.missed ?? [],
            dismissed: data.dismissed ?? [],
            quiet: data.quiet ?? [],
            rings: data.rings ?? [],
            // A server from before the rule lets everybody start.
            canStart: data.canStart ?? true,
        };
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

/** "Not now" to a ringing huddle, or its missed notice closed (MIP-3895). */
export const requestDismiss = async (
    accessToken: string | null,
    huddleId: string
): Promise<void> => {
    await client(accessToken).post(
        `${v3ApiBaseURL()}/api/v3/huddles/${huddleId}/dismiss/`,
        { deviceId: getDeviceId() },
        { suppressErrorToast: true }
    );
};

const ringUrl = (huddleId: string) => `${v3ApiBaseURL()}/api/v3/huddles/${huddleId}/ring/`;

/** The members of the chat who are not in the call and can be rung into it (MIP-3965). */
export const fetchRingable = async (
    accessToken: string | null,
    huddleId: string
): Promise<string[]> => {
    const { data } = await client(accessToken).get<{ people: string[] }>(ringUrl(huddleId), {
        suppressErrorToast: true,
    });
    return data.people;
};

/** Rings one of them. Only somebody in the call may. */
export const requestRing = async (
    accessToken: string | null,
    huddleId: string,
    userId: string
): Promise<void> => {
    await client(accessToken).post(ringUrl(huddleId), { userId }, { suppressErrorToast: true });
};

/** Starts the chat's huddle, or joins the one that runs. Throws `HuddleRefused`. */
export const requestJoin = async (
    accessToken: string | null,
    channelId: string
): Promise<JoinAnswer> => {
    try {
        const { data } = await client(accessToken).post<JoinAnswer>(
            `${v3ApiBaseURL()}/api/v3/channels/${channelId}/huddle/join/`,
            // The server sends this browser no card about what was just done in it.
            { deviceId: getDeviceId() },
            { suppressErrorToast: true }
        );
        return data;
    } catch (error) {
        throw error instanceof HuddleRefused ? error : asRefusal(error);
    }
};
