import axios from "axios";

import { v3ApiBaseURL } from "../../../services/v3Api";
import { refusalFrom, type TextRefusal } from "./textRefusal";

const CHECK_TIMEOUT_MS = 5000;

/**
 * A comment in a note or a task's text is written straight into the shared document, so the API
 * never sees it: the app asks here first (MIP-3694). Call it only while report and block is on.
 *
 * Only a refusal stops the comment. When the check itself fails (no network, a server error, too
 * many requests) the comment is written, as it is while the filter is off.
 */
export const checkText = async (
    accessToken: string | null,
    teamId: string,
    body: unknown
): Promise<TextRefusal | null> => {
    if (!accessToken || !teamId) return null;
    try {
        await axios.post(
            `${v3ApiBaseURL()}/api/v3/text-check/`,
            { teamId, body },
            {
                headers: { Authorization: `Bearer ${accessToken}` },
                withCredentials: true,
                timeout: CHECK_TIMEOUT_MS,
                suppressErrorToast: true,
            }
        );
        return null;
    } catch (error) {
        const res = axios.isAxiosError(error) ? error.response : undefined;
        return res?.status === 422 ? refusalFrom(res.data) : null;
    }
};
