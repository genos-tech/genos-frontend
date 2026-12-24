import axios from "axios";

import { v3ApiBaseURL } from "../../../services/v3Api";
import { refusalFrom, type TextRefusal } from "./textRefusal";

const CHECK_TIMEOUT_MS = 5000;

/**
 * Asks whether the filter takes the text of a comment that is not sent through a write of the API,
 * before it is written (MIP-3694). Call it only while report and block is on. `null` means go on:
 * only a refusal stops the comment.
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
