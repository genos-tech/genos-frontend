// The signed-in phones in Settings > Security (MIP-3538): thin wrappers over
// `/user/app-sessions/`, see genos-api `origin/views/common/signed_in_phones_views.py`.
//
// Like `passkeys.ts`, every call answers a typed result instead of throwing: the section words
// each one itself. While the server has the phone app's sign-in switched off every route answers
// 404, which `listSignedInPhones` reports as "off".

import axios from "axios";

import { authApi } from "../../../services/api";
import { recentRefusal, type RecentAuthAsk } from "../../../services/recentAuth";

export interface SignedInPhone {
    id: string;
    signedInAt: string;
    lastUsedAt: string;
}

interface PhoneWire {
    id: string;
    app: string;
    signed_in_at: string;
    last_used_at: string;
}

/** `off`: this server has no phone sign-in (switched off), so there is nothing to show. */
export type PhoneList =
    | { status: "ok"; phones: SignedInPhone[] }
    | { status: "off" }
    | { status: "error" };

export type SignOutPhoneResult =
    | { status: "ok" }
    /** No such phone: signed out somewhere else already, or this server's phone sign-in is off. */
    | { status: "gone" }
    /** Ask "Confirm it's you" first, and how. */
    | { status: "confirm"; ask: RecentAuthAsk }
    | { status: "throttled" | "network" | "error" };

const NO_TOAST = { suppressErrorToast: true } as const;
const URL = "/user/app-sessions/";

const statusOf = (error: unknown) =>
    axios.isAxiosError(error) ? error.response?.status : undefined;

export const listSignedInPhones = async (accessToken: string | null): Promise<PhoneList> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error" };
    try {
        const res = await api.get<PhoneWire[]>(URL, NO_TOAST);
        if (!Array.isArray(res.data)) return { status: "error" };
        return {
            status: "ok",
            phones: res.data.map((row) => ({
                id: row.id,
                signedInAt: row.signed_in_at,
                lastUsedAt: row.last_used_at,
            })),
        };
    } catch (error) {
        return { status: statusOf(error) === 404 ? "off" : "error" };
    }
};

/** Sign out the phone `id`, or every phone when it is null. */
export const signOutPhone = async (
    accessToken: string | null,
    id: string | null,
    recentAuthToken: string | undefined
): Promise<SignOutPhoneResult> => {
    const api = authApi(accessToken);
    if (!api) return { status: "error" };
    try {
        await api.delete(id === null ? URL : `${URL}${id}/`, {
            data: { recent_auth_token: recentAuthToken },
            ...NO_TOAST,
        });
        return { status: "ok" };
    } catch (error) {
        const ask = recentRefusal(error);
        if (ask) return { status: "confirm", ask };
        const status = statusOf(error);
        if (status === undefined) return { status: "network" };
        if (status === 404) return { status: "gone" };
        return { status: status === 429 ? "throttled" : "error" };
    }
};
