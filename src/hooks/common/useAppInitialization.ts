import { useEffect, useRef, useState } from "react";

import { useAuth } from "../../context/authState";
import { initDB } from "../../db/config/schema";
import { DatabaseUtils } from "../../db/utils/database";
import { clearTeamHydrated } from "../../services/hydrationState";
import { syncStatus } from "../../services/syncStatus";
import { useMyself } from "./useAuth";
import { useMentionGroups } from "./useMentionGroups";
import { useTeamEmoji } from "./useTeamEmoji";
import { useTeamManagement } from "./useTeamManagement";
import { useUIStateManagement } from "./useUIStateManagement";

const SWITCH_CEILING_MS = 8_000;

export const useAppInitialization = () => {
    const { accessToken } = useAuth();
    const { myself, setMyself, supersededByTeamName } = useMyself(accessToken);
    const useUISM = useUIStateManagement();
    const useTEM = useTeamManagement(myself, accessToken);
    // Single instance of the mention-group cache for the whole app —
    // surfaced via `MentionGroupsProvider` in App.tsx so every editor's
    // `@` suggestion menu reads from the same fetched list instead of
    // each editor instance hitting `/mention-group/` on its own.
    const useMGM = useMentionGroups(myself, accessToken);
    // Same single-fetch treatment for the team custom-emoji catalog.
    // The hook also mirrors every fetch into the module-level
    // `teamEmojiStore` for the non-React consumers (`:` suggestions).
    const useTEJ = useTeamEmoji(myself, accessToken);

    // Track the team we last initialized for so we can detect a real switch
    // (vs. the initial mount where currentTeamId starts as "").
    const lastInitializedTeamIdRef = useRef<string>("");

    // The managers are new objects every render; the team-switch effect below
    // runs on `myself` only and reads the latest ones through this ref.
    const managersRef = useRef({ useTEM, useUISM });
    managersRef.current = { useTEM, useUISM };

    // On from the moment a switch is seen until the boot screen takes over (MIP-2776): clearing
    // the previous team's cache can take a while, and the old team must not sit there meanwhile.
    const [isSwitchingTeam, setIsSwitchingTeam] = useState(false);

    // Initialize database
    useEffect(() => {
        initDB();
    }, []);

    // Initialize current team and (on team switch) wipe team-scoped state.
    //
    // The `popTeamUsersWorker` interval that hydrates `teamMemberProfiles`
    // lives in `useTeamManagement` itself; running a second copy here
    // doubled the per-minute reference flips on the same map and added
    // no signal. Removed.
    useEffect(() => {
        // `initCurrentTeam()` (the `/team/exist/` findTeam call) is already
        // fired by `useTeamManagement`'s own `[myself]` effect — calling it
        // here too fired findTeam twice on boot. This effect only owns the
        // team-switch IDB wipe + isLoading toggle below.
        const { useTEM, useUISM } = managersRef.current;
        if (myself.teamId !== useTEM.currentTeamId) {
            const previousTeamId = lastInitializedTeamIdRef.current;
            const isTeamSwitch = previousTeamId !== "" && previousTeamId !== myself.teamId;

            if (isTeamSwitch) {
                // The user switched teams. Wipe all team-scoped IndexedDB stores
                // BEFORE flipping isLoading on, so InitialLoad's workers re-fetch
                // fresh data into an empty cache. Without this, stale chats/projects/
                // notes/tasks from the previous team leak into the new team.
                setIsSwitchingTeam(true);
                // A wipe that never answers must not hold the screen.
                const ceiling = setTimeout(() => setIsSwitchingTeam(false), SWITCH_CEILING_MS);
                const clear = async () => {
                    await DatabaseUtils.clearTeamScopedStores();
                    // The new team's IDB is now empty — drop the hydrated
                    // marker so `loadInitialData` treats it as a cold start
                    // (waits for the first refresh) instead of flashing an
                    // empty shell from the wiped cache.
                    clearTeamHydrated();
                    // ...and so is what the previous team's sync said failed.
                    syncStatus.reset();
                    useTEM.setCurrentTeamId(myself.teamId);
                    useUISM.setIsLoading(true);
                    lastInitializedTeamIdRef.current = myself.teamId;
                };
                void clear().finally(() => {
                    clearTimeout(ceiling);
                    setIsSwitchingTeam(false);
                });
            } else {
                useTEM.setCurrentTeamId(myself.teamId);
                useUISM.setIsLoading(true);
                lastInitializedTeamIdRef.current = myself.teamId;
            }
        }
    }, [myself]);

    return {
        accessToken,
        myself,
        setMyself,
        useUISM,
        isSwitchingTeam,
        useTEM,
        useMGM,
        useTEJ,
        supersededByTeamName,
    };
};
