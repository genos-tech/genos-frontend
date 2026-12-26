import { AI_CONSENT_VERSION } from "../features/webPart/aiConsent";
import { authApi } from "./api";

export interface AiConsentState {
    /** The server asks this session before it uses AI. */
    required: boolean;
    agreed: boolean;
}

export async function getAiConsent(accessToken: string | null): Promise<AiConsentState | null> {
    const api = authApi(accessToken);
    if (!api) return null;
    try {
        const res = await api.get<AiConsentState>("/ai-consent/", { suppressErrorToast: true });
        return res.data;
    } catch {
        return null;
    }
}

export type SaveAiConsent = "saved" | "outdated" | "failed";

export async function saveAiConsent(
    accessToken: string | null,
    agreed: boolean
): Promise<SaveAiConsent> {
    const api = authApi(accessToken);
    if (!api) return "failed";
    try {
        await api.put(
            "/ai-consent/",
            { agreed, version: AI_CONSENT_VERSION },
            { suppressErrorToast: true }
        );
        return "saved";
    } catch (error) {
        // 409: the server asks a newer question than this page shows.
        const status = (error as { response?: { status?: number } }).response?.status;
        return status === 409 ? "outdated" : "failed";
    }
}
