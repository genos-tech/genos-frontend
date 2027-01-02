import axios from "axios";

import { getMessages } from "../../../i18n";
import { nonAuthApi } from "../../../services/api";
import type { SignInResponse } from "../../../types/admin";

export type VerifyEmailResult =
    /** The address is confirmed and the person signs in as usual. */
    | { kind: "verified" }
    /** This is the browser that signed up: the server made a session (MIP-4355). */
    | { kind: "signedIn"; session: SignInResponse }
    | { kind: "failed" };

const VERIFIED = { kind: "verified" } as const;

const send = async (token: string): Promise<VerifyEmailResult> => {
    const api = nonAuthApi();
    try {
        const res = await api.post("/user/verify-email/signin/", { token });
        return res.data?.access ? { kind: "signedIn", session: res.data } : VERIFIED;
    } catch (error: unknown) {
        // A server from before this route confirms the address only.
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (status !== 404 && status !== 405) throw error;
        await api.get("/user/verify-email/", { params: { token } });
        return VERIFIED;
    }
};

// A link works once, so one page asks once: React runs a new page's effects twice in development.
const asked = new Map<string, Promise<VerifyEmailResult>>();

/**
 * Consume a verification token from the URL the user clicked in their inbox. On failure it
 * surfaces the backend's `detail` (currently always `"invalid_or_expired"`).
 */
export const verifyEmail = async (
    token: string,
    setErrorMessage?: (value: string) => void
): Promise<VerifyEmailResult> => {
    try {
        let request = asked.get(token);
        if (!request) {
            request = send(token);
            asked.set(token, request);
        }
        return await request;
    } catch (error: unknown) {
        const m = getMessages().admin.auth.errors;
        if (axios.isAxiosError(error)) {
            if (!error.response) {
                asked.delete(token);
                console.error("Network error:", error.message);
                setErrorMessage?.(m.network);
            } else if (error.response.status === 400) {
                const detail = error.response.data?.detail;
                setErrorMessage?.(typeof detail === "string" ? detail : m.generic);
            } else {
                asked.delete(token);
                console.error("API error:", error.response.status, error.response.data);
                setErrorMessage?.(m.generic);
            }
        } else {
            asked.delete(token);
            console.error("Unexpected error:", error);
            setErrorMessage?.(m.unexpected);
        }
        return { kind: "failed" };
    }
};

/**
 * Request a fresh verification email. Backend always returns 200 (no
 * enumeration), so any 2xx is treated as success.
 */
export const resendVerificationEmail = async (
    email: string,
    setErrorMessage?: (value: string) => void
): Promise<boolean> => {
    try {
        const api = nonAuthApi();
        await api.post("/user/verify-email/resend/", { email });
        return true;
    } catch (error: unknown) {
        const m = getMessages().admin.auth.errors;
        if (axios.isAxiosError(error)) {
            if (!error.response) {
                console.error("Network error:", error.message);
                setErrorMessage?.(m.network);
            } else {
                console.error("API error:", error.response.status, error.response.data);
                setErrorMessage?.(m.generic);
            }
        } else {
            console.error("Unexpected error:", error);
            setErrorMessage?.(m.unexpected);
        }
        return false;
    }
};
