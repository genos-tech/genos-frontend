import axios from "axios";

import { getMessages } from "../../../i18n";
import { resolveInitialLocale } from "../../../i18n/localeSource";
import { authApi } from "../../../services/api";

export const joinTeam = async (
    accessToken: string | null,
    teamId: string,
    attendeeId: string,
    setErrorMessage?: (value: string) => void,
    /** For a background check: a refusal raises no error toast. */
    quiet?: boolean
) => {
    const m = getMessages().admin.auth.errors;
    try {
        const api = authApi(accessToken);
        if (api) {
            const res = await api.post(
                "/team/join/",
                // A first join writes the guide in the language the app shows (MIP-4355).
                { team_id: teamId, attendee_id: attendeeId, language: resolveInitialLocale() },
                { suppressErrorToast: quiet }
            );
            return res.data;
        } else {
            console.error("Unauthorized. Authentication token was not found.");
            if (setErrorMessage) {
                setErrorMessage(m.tokenMissing);
            }
        }
    } catch (error: unknown) {
        if (axios.isAxiosError(error)) {
            if (error.response?.status === 400) {
                console.error("HTTP 400 error:", error.response?.data);
                if (setErrorMessage) {
                    setErrorMessage(m.teamNotFoundShort);
                }
            } else if (error.response?.status === 401) {
                console.error("HTTP 401 error:", error.response?.data);
                if (setErrorMessage) {
                    setErrorMessage(m.unauthorized);
                }
            } else if (error.response?.status === 403 && !error.response.data?.has_access) {
                // Nothing of theirs is left in the team: the caller must not enter it. A guest
                // is refused too (they are not a member), with `has_access`.
                setErrorMessage?.(getMessages().app.snackbar.permissionDenied);
                return { refused: true };
            } else {
                console.error("API error:", error.response?.status, error.response?.data);
            }
        } else {
            console.error("Unexpected error:", error);
        }
    }
};
