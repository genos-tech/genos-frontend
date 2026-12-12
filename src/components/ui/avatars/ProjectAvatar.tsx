import { useState } from "react";
import { Socket } from "socket.io-client";

import { ProjectProfileDialogs } from "../../../features/admin/components/modals/ProjectProfileDialogs";
import { ChatManagementState } from "../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../hooks/common/useUIStateManagement";
import { fmt, useTranslation } from "../../../i18n";
import { UserProps } from "../../../types/admin";
import { AllChatProps } from "../../../types/chat";
import { buildAvatarSrc } from "../../../utils/avatarSrc";
import { Clickable } from "../Clickable";
import { ProjectChatAvatar } from "./ChatKindAvatar";

type ProjectAvatarProps = {
    socket: Socket | null;
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    avatarSize?: number;
    /**
     * Whether a click opens the project profile (default). A picker passes `false`: the picture of
     * a control opens the control, not another dialog (MIP-1981).
     */
    clickable?: boolean;
    pmChat: AllChatProps;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
};
export const ProjectAvatar = (props: ProjectAvatarProps) => {
    const { useTEM, socket, myself, setMyself, avatarSize, pmChat, useCM, useUISM } = props;
    const { t } = useTranslation();
    const clickable = props.clickable !== false;
    const [openModalProjectProfile, setOpenModalProjectProfile] = useState<boolean>(false);
    const _avatarSize = avatarSize || 32;
    if (!clickable) {
        return (
            <ProjectChatAvatar size={_avatarSize} src={buildAvatarSrc(pmChat.profileImagePath)} />
        );
    }
    return (
        // A press stays here, as with `GMAvatar`: the row the avatar sits in does not open too.
        <div onClick={(event) => event.stopPropagation()}>
            <Clickable
                height={_avatarSize}
                position="relative"
                width={_avatarSize}
                label={fmt(t.chat.avatarButtons.projectProfile, {
                    name: pmChat.chatName || pmChat.project?.projectName || "",
                })}
                onActivate={() => setOpenModalProjectProfile(true)}
            >
                <ProjectChatAvatar
                    size={_avatarSize}
                    src={buildAvatarSrc(pmChat.profileImagePath)}
                />
            </Clickable>

            <ProjectProfileDialogs
                myself={myself}
                open={openModalProjectProfile}
                pmChat={pmChat}
                setMyself={setMyself}
                setOpen={setOpenModalProjectProfile}
                socket={socket}
                useCM={useCM}
                useTEM={useTEM}
                useUISM={useUISM}
            />
        </div>
    );
};
