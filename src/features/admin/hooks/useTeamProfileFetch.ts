import { useRef, useState } from "react";

import { toast } from "../../../components/ui/feedback/toastStore";
import { useTranslation } from "../../../i18n";
import { trackPending } from "../../../services/pending/pendingStore";
import { TeamProfileProps } from "../../../types/admin";
import { loadMyTeams } from "../services/loadMyTeams";

/**
 * The current team's profile is not held in state, so it is fetched when someone asks to see
 * it. While that runs the top bar shows and `loading` is on, for the caller to draw the
 * dialog's frame (MIP-2776). `cancel` drops the answer.
 */
export const useTeamProfileFetch = (
    accessToken: string | null,
    userId: string,
    teamId: string,
    onProfile: (profile: TeamProfileProps) => void
) => {
    const { t } = useTranslation();
    const [loading, setLoading] = useState(false);
    const attemptRef = useRef(0);

    const cancel = () => {
        attemptRef.current += 1;
        setLoading(false);
    };

    const open = async () => {
        if (accessToken === null) return;
        const attempt = ++attemptRef.current;
        setLoading(true);
        const teams: TeamProfileProps[] | undefined = await trackPending(
            loadMyTeams(accessToken, userId)
        );
        if (attempt !== attemptRef.current) return;
        setLoading(false);
        const found = teams?.find((team) => team.teamId === teamId);
        if (found) onProfile(found);
        else toast.error(t.common.feedback.loadFailedBody);
    };

    return { loading, open, cancel };
};
