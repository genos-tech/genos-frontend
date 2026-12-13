import { ComponentProps, useEffect, useState } from "react";
import { Socket } from "socket.io-client";

import { DialogLoadFailed } from "../../../../components/ui/modal/DialogLoadFailed";
import { PROFILE_MODAL_Z_INDEX } from "../../../../components/ui/styles/commonStyle";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { useCloseOnBack } from "../../../../hooks/common/useCloseOnBack";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { UserProps } from "../../../../types/admin";
import { screenWhenLoaded } from "../../../../utils/preloadableLazy";
import {
    onProjectProfileRequest,
    ProjectProfileRequest,
    publishOpenableProjects,
} from "../../services/projectProfileLink";
import type { ProjectProfileDialogs } from "./ProjectProfileDialogs";

// The dialog is large and this host is in the entry chunk: its code comes when first asked for.
const Dialogs = screenWhenLoaded<ComponentProps<typeof ProjectProfileDialogs>>(
    () => import("./ProjectProfileDialogs").then((m) => m.ProjectProfileDialogs),
    ({ open, setOpen }) => <DialogLoadFailed open={open} onClose={() => setOpen(false)} />
);

type Props = {
    socket: Socket | null;
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
};

/**
 * The project profile asked for from anywhere (`projectProfileLink`, MIP-3201): the dialog the
 * project's avatar opens, one instance at the App root, above the view that asked.
 */
export const ProjectProfileHost = (props: Props) => {
    const { useCM } = props;
    const [request, setRequest] = useState<ProjectProfileRequest | null>(null);
    useEffect(() => onProjectProfileRequest(setRequest), []);

    // The profile hangs off the project's chat (chat type 3).
    const chats = useCM.allChats;
    useEffect(() => {
        publishOpenableProjects(
            chats.flatMap((c) => (c.chatType === 3 && c.project ? [c.project.projectId] : []))
        );
    }, [chats]);
    useEffect(() => () => publishOpenableProjects([]), []);

    const pmChat = request
        ? chats.find((c) => c.chatType === 3 && c.project?.projectId === request.projectId)
        : undefined;
    // Left the project or changed team: forget the request, or it would open again by itself.
    if (request && !pmChat) setRequest(null);
    // Back closes the profile first, then the view under it.
    useCloseOnBack(!!pmChat, () => setRequest(null));

    if (!request || !pmChat) return null;
    return (
        <Dialogs
            key={pmChat.chatId}
            focusSection={request.focusSection}
            myself={props.myself}
            pmChat={pmChat}
            setMyself={props.setMyself}
            setOpen={(open) => setRequest(open ? request : null)}
            socket={props.socket}
            useCM={useCM}
            useTEM={props.useTEM}
            useUISM={props.useUISM}
            zIndex={Math.max(PROFILE_MODAL_Z_INDEX, (request.hostZIndex ?? 0) + 2)}
            open
        />
    );
};
