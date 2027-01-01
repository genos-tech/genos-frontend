import { useEffect, useState } from "react";

import { fetchFirstSteps, FirstStepsState } from "./firstStepsApi";

/** How often the page asks while it is visible, and after it has waited for a while. */
export const POLL_MS = 5_000;
export const SLOW_POLL_MS = 15_000;
export const SLOW_AFTER_MS = 2 * 60_000;
/** How long a wait is ordinary. After it, the page says what usually went wrong. */
export const HELP_AFTER_MS = 3 * 60_000;
/** Claude goes on writing after its first line: the last step keeps looking for this long. */
export const DONE_POLLS_MS = 2 * 60_000;

/**
 * What Genos knows about this person's AI app (MIP-4187), asked again while `polls`.
 *
 * One request at a time, every `POLL_MS` while the page is visible and slower after
 * `SLOW_AFTER_MS`. A hidden page asks nothing, and asks at once when it is looked at again (the
 * person is coming back from Claude). `restartKey` restarts the slow-down (a new step).
 *
 * `state` is null until the first answer. `asked` is true after the first try, answered or not.
 */
export const useFirstStepsState = (
    getToken: () => string | null,
    sessionKey: string | null,
    teamId: string,
    polls: boolean,
    restartKey: string
) => {
    const [state, setState] = useState<FirstStepsState | null>(null);
    const [asked, setAsked] = useState(false);

    useEffect(() => {
        if (!teamId || !getToken()) return;
        let stopped = false;
        let busy = false;
        let timer: number | undefined;
        const started = Date.now();

        const ask = async () => {
            window.clearTimeout(timer);
            if (busy || stopped) return;
            busy = true;
            const answer = await fetchFirstSteps(getToken(), teamId);
            busy = false;
            if (stopped) return;
            if (answer) setState(answer);
            setAsked(true);
            if (!polls || document.visibilityState === "hidden") return;
            const delay = Date.now() - started < SLOW_AFTER_MS ? POLL_MS : SLOW_POLL_MS;
            timer = window.setTimeout(() => void ask(), delay);
        };
        const onVisible = () => {
            if (document.visibilityState === "visible") void ask();
        };

        void ask();
        if (polls) document.addEventListener("visibilitychange", onVisible);
        return () => {
            stopped = true;
            window.clearTimeout(timer);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [getToken, sessionKey, teamId, polls, restartKey]);

    return { state, asked };
};
