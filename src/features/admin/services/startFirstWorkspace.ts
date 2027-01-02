import axios from "axios";

import { resolveInitialLocale } from "../../../i18n/localeSource";
import { authApi } from "../../../services/api";
import type { Team } from "../../../types/admin";

/**
 * The first workspace of a person with no team (MIP-3427): `POST /team/start/`.
 *
 * The server decides whether the person may have one (never a demo account, never someone who has
 * or had a team, was invited, asked to join a team or is a guest) and makes at most one, however
 * often it is asked. The app only asks after the team list loaded empty.
 *
 *  - `created`: the workspace is made and the person is its owner.
 *  - `refused`: the server said no (`reason`); nothing was written. Show the team page as before.
 *  - `failed`: no answer, or an error. Nothing is known: show the team page with its error.
 */
export type StartFirstWorkspaceResult =
    | { kind: "created"; team: Pick<Team, "teamId" | "teamName"> }
    | { kind: "refused"; reason: string }
    | { kind: "failed" };

export const startFirstWorkspace = async (
    accessToken: string | null,
    teamName: string
): Promise<StartFirstWorkspaceResult> => {
    const api = authApi(accessToken);
    if (!api) return { kind: "failed" };
    try {
        // A refusal is an answer, not an error: no toast.
        const res = await api.post(
            "/team/start/",
            // The starter content is written in the language the app shows (MIP-4355).
            { team_name: teamName, with_starter: true, language: resolveInitialLocale() },
            { suppressErrorToast: true }
        );
        const details = res.data?.teamDetails;
        if (res.data?.created === true && details?.teamId) {
            return {
                kind: "created",
                team: { teamId: String(details.teamId), teamName: String(details.teamName ?? "") },
            };
        }
        return { kind: "failed" };
    } catch (error: unknown) {
        if (axios.isAxiosError(error) && error.response?.status === 409) {
            const reason = error.response.data?.reason;
            return { kind: "refused", reason: typeof reason === "string" ? reason : "unknown" };
        }
        console.error("First workspace failed:", error);
        return { kind: "failed" };
    }
};
