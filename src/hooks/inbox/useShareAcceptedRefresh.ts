import { useEffect } from "react";

import {
    SHARE_ACCEPTED_EVENT,
    type ShareAcceptedDetail,
} from "../../features/inbox/shareAcceptedEvent";
import { useLatestRef } from "../common/useLatestRef";

export interface ShareListLoaders {
    projects: () => unknown;
    chats: () => unknown;
    noteFolders: () => unknown;
}

/** Reads again the list an accepted share just added to, so it is there at once. */
export const useShareAcceptedRefresh = (loaders: ShareListLoaders): void => {
    const latest = useLatestRef(loaders);

    useEffect(() => {
        const onAccepted = (event: Event) => {
            const { objectType } = (event as CustomEvent<ShareAcceptedDetail>).detail;
            if (objectType === "project") {
                void latest.current.projects();
                // The project brings its chat, which also carries the project's picture.
                void latest.current.chats();
            } else if (objectType === "channel") {
                void latest.current.chats();
            } else {
                void latest.current.noteFolders();
            }
        };
        window.addEventListener(SHARE_ACCEPTED_EVENT, onAccepted);
        return () => window.removeEventListener(SHARE_ACCEPTED_EVENT, onAccepted);
    }, [latest]);
};
