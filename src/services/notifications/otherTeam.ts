/** News of a team of the person that is not the open one (MIP-4139, MIP-4154). */
import { notePathFor } from "../../features/notes/common/utils/noteTarget";
import { chatTypeCodeToSlug } from "../../utils/entityHref";
import { intentDestination } from "./intentDestination";
import type { NotificationIntent } from "./types";

export interface OtherTeam {
    teamName: string;
    /** Opens this page of that team. */
    open: (path: string) => void;
}

/** The address of what a click on it opens. The page has to change the team first, and what it
 *  knows of chats and notes is the old team's until then. */
export const pathOfIntent = (intent: NotificationIntent): string => {
    const to = intentDestination(intent);
    switch (to.kind) {
        case "note": {
            const { source } = intent;
            const note =
                to.noteId !== undefined &&
                notePathFor(
                    {
                        noteType: to.noteType as 1 | 2 | 3,
                        noteId: to.noteId,
                        commentHost: { ...source },
                    },
                    ""
                );
            return note || "/workspace/notes";
        }
        case "chat": {
            const chat = `/workspace/chat/${chatTypeCodeToSlug(to.chatType)}/${to.chatId}`;
            return to.threadId ? `${chat}/thread/${to.threadId}` : chat;
        }
        case "callback":
            return "/workspace";
        default:
            return to.path;
    }
};

/** The message names the team, and a click opens it there. It is never on screen: what the page
 *  shows is the open team's. */
export const fromOtherTeam = (intent: NotificationIntent, team: OtherTeam): NotificationIntent => {
    const { isOnScreen: _isOnScreen, url: _url, ...rest } = intent;
    const path = pathOfIntent(intent);
    return {
        ...rest,
        title: `${team.teamName} • ${intent.title}`,
        onOpen: () => team.open(path),
    };
};
