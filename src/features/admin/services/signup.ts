import axios from "axios";

import { getMessages } from "../../../i18n";
import { nonAuthApi } from "../../../services/api";
import type { SignUpResponse, SignUpVerificationResponse } from "../../../types/admin";
import { passwordRejectionMessage } from "../utils/passwordRejection";
import { isHumanCheckRefusal } from "../utils/turnstile";

export const signUp = async (
    username: string,
    email: string,
    password: string,
    setErrorMessage?: (value: string) => void,
    inviteToken?: string,
    acceptedTerms = false,
    turnstileToken?: string
): Promise<SignUpResponse | SignUpVerificationResponse | undefined> => {
    try {
        const api = nonAuthApi();
        const body: Record<string, unknown> = {
            username,
            email,
            password,
            // The signup checkbox. The server refuses a signup without it
            // (400, code "terms_not_accepted") and records when and which
            // text was accepted.
            accepted_terms: acceptedTerms,
        };
        // When present, the backend validates the token + email match,
        // auto-verifies, auto-joins the team, and returns a SignUpResponse
        // (with `access`) instead of the verification-email response.
        if (inviteToken) body.invite_token = inviteToken;
        if (turnstileToken) body.turnstile_token = turnstileToken;
        const res = await api.post("/user/signup/", body);
        return res.data as SignUpResponse | SignUpVerificationResponse;
    } catch (error: unknown) {
        const m = getMessages().admin.auth.errors;
        if (axios.isAxiosError(error)) {
            if (!error.response) {
                console.error("Network error:", error.message);
                setErrorMessage?.(m.network);
            } else if (isHumanCheckRefusal(error.response)) {
                setErrorMessage?.(m.humanCheck);
            } else if (
                error.response.status === 400 &&
                (error.response.data as { code?: string } | undefined)?.code ===
                    "terms_not_accepted"
            ) {
                setErrorMessage?.(getMessages().admin.auth.signUp.consent.required);
            } else if (
                error.response.status === 400 &&
                passwordRejectionMessage(error.response.data)
            ) {
                setErrorMessage?.(passwordRejectionMessage(error.response.data) as string);
            } else if (error.response.status === 400) {
                console.error("HTTP 400 error:", error.response.data);
                setErrorMessage?.(m.duplicateEmail);
            } else {
                console.error("API error:", error.response.status, error.response.data);
                setErrorMessage?.(m.generic);
            }
        } else {
            console.error("Unexpected error:", error);
            setErrorMessage?.(m.unexpected);
        }
    }
};
