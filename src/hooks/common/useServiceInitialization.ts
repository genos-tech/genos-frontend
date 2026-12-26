import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";

import { askWhen } from "../../features/webPart/askWhen";
import type { UserProps } from "../../types/admin";
import { useChatManagement } from "../chats/useChatManagement";
import { useInboxManagement } from "../inbox/useInboxManagement";
import { useNoteManagement } from "../notes/useNoteManagement";
import { useLatestRef } from "./useLatestRef";

interface UseServiceInitializationProps {
    myself: UserProps;
    accessToken: string;
    currentTeamId: string;
    isLoading: boolean;
    socketInstance: unknown;
}

// Service identifier derived from the current URL. Using a discrete tag
// (instead of `location.pathname` directly) keeps the service-init effect
// firing only when the user crosses a service boundary — re-deriving on
// every intra-service URL change (e.g. moving between two tasks) would
// rerun the init blocks and clobber state.
type ActiveService = "inbox" | "chat" | "tasks" | "notes" | null;

const deriveActiveService = (pathname: string): ActiveService => {
    if (pathname.includes("/workspace/inbox")) return "inbox";
    if (pathname.includes("/workspace/chat")) return "chat";
    if (pathname.includes("/workspace/tasks")) return "tasks";
    if (pathname.includes("/workspace/notes")) return "notes";
    return null;
};

export const useServiceInitialization = ({
    myself,
    accessToken,
    currentTeamId,
    isLoading,
    socketInstance,
}: UseServiceInitializationProps) => {
    const location = useLocation();
    const activeService = useMemo<ActiveService>(
        () => deriveActiveService(location.pathname),
        [location.pathname]
    );
    const useNM = useNoteManagement(myself, accessToken);
    // There used to be a `useTaskManagement` here too. App.tsx never read it
    // (the real one is built in `useProjectTaskManagement`), so its 35 state
    // slots, its effects and its boot-time `/task/meta/` request only cost
    // renders: every setter in it re-rendered `AppBody`. Removed (MIP-971).
    const useCM = useChatManagement(myself, accessToken);
    const useIM = useInboxManagement(currentTeamId);
    // Note: a third `useTeamManagement(myself, accessToken)` used to live
    // here and was destructured-but-unused in `App.tsx`. Its worker
    // effects still ran (a third 60 s interval against the same data),
    // churning `teamMemberProfiles` references for no consumer. Removed.
    // The "real" `useTEM` is created in `useAppInitialization` and
    // threaded through `App.tsx` to every feature route that needs it.

    // The effects below read the managers (new objects on every render) through
    // this, so that only their own trigger runs them.
    const latestRef = useLatestRef({ useNM, useCM, useIM, socketInstance });

    // Reset states when team changes.
    // We MUST clear all team-scoped React state here (in addition to wiping IndexedDB
    // in useAppInitialization). Otherwise:
    //   - funcSetAllChats merges previous-team chats into the new team's list
    //   - currentMainChat / activityMessages / inbox can briefly render stale data
    //   - notes still reference IDs from the previous team
    useEffect(() => {
        const { useNM, useCM, useIM } = latestRef.current;
        // Notes
        useNM.initializeNoteStates();
        useNM.setIsTaskNoteVisible(false);

        // Tasks are reset in `useProjectTaskManagement`.

        // Chats: wipe both lists and currently-open chats so the new team starts clean.
        useCM.setAllChats([]);
        useCM.setActivityMessages([]);
        useCM.setFlaggedMessages([]);
        useCM.setUnReadChatCounts({});
        useCM.setUnReadActivityMessageCounts(-1);
        useCM.setUnReadChatAndActivityCounts(0);
        useCM.setCurrentMainChat(undefined);
        useCM.setCurrentSubChat(undefined);
        useCM.setCurrentThreadChat(undefined);
        useCM.setIsThreadTaskVisible(false);
        useCM.setIsChatNoteVisibleInChat(false);
        useCM.setIsSubChatVisible(false);
        useCM.setIsThreadVisible(false);

        // Inbox
        useIM.setInboxItems([]);
        useIM.setUnReadInboxItemCount(0);
    }, [currentTeamId, latestRef]);

    // Handle service-specific initialization. Fires only when the URL
    // crosses into a different service (see `deriveActiveService`).
    //
    // Tab strip is now managed by `useNoteTabs` and persisted per team.
    // We no longer swap `tabItems`/`tmpTabItems` based on the active
    // service — the notes-home tab strip is independent of chat/task
    // page activity (see `useChatPanelNote` for the isolated chat-page
    // panel state).
    useEffect(() => {
        const { useNM, socketInstance } = latestRef.current;
        if (activeService === "inbox") {
            // Nothing to do here.
        } else if (activeService === "chat") {
            // Nothing to do here (the task preview is closed by
            // `useProjectTaskManagement`).
        } else if (activeService === "tasks") {
            useNM.setIsTaskNoteVisible(false);
        } else if (activeService === "notes") {
            // Notes-home tabs are rehydrated by `tabsApi.rehydrate()` on
            // team change; nothing to do here.
            if (socketInstance) {
                useNM.popInitialNote();
            }
        }
    }, [activeService, latestRef]);

    // The chats: in a screen of the phone app, once it is drawn (MIP-3743).
    useEffect(() => {
        if (isLoading !== false) return;
        return askWhen("channels", () => void latestRef.current.useCM.funcSetAllChats());
    }, [isLoading, latestRef]);

    // Initialize data when loading completes
    useEffect(() => {
        const { useCM, useIM } = latestRef.current;
        if (isLoading === false) {
            useIM.funcSetInboxItems();

            useCM.funcSetFlaggedMessages();
            useCM.funcSetActivityMessages();

            // Note: team-member hydration is now driven by the
            // `popTeamUsersWorker` effect inside `useTeamManagement`
            // itself, which runs on every `myself` change and on a 60 s
            // interval. Calling `funcSetTeamMembers()` here would only
            // populate the (now-removed) orphan instance's local state.
        }
    }, [isLoading, latestRef]);

    // The note lists load when a surface that shows them is on screen, not at boot
    // (MIP-2725). On the notes page the sidebar loads the shared and team lists itself.
    const noteListsNeeded =
        activeService === "notes" || useNM.isTaskNoteVisible || useCM.isChatNoteVisibleInChat;
    const { ensureNoteLists } = useNM;
    useEffect(() => {
        if (isLoading !== false || !noteListsNeeded) return;
        return askWhen(
            "noteLists",
            () => void ensureNoteLists({ withShared: activeService !== "notes" })
        );
    }, [isLoading, noteListsNeeded, activeService, myself.teamId, ensureNoteLists]);

    return {
        useNM,
        useCM,
        useIM,
    };
};
