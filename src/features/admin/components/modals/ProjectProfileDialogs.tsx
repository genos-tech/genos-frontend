import { useState } from "react";
import { Socket } from "socket.io-client";

import { rememberedPerson } from "../../../../components/ui/avatars/userDirectory";
import { ChatManagementState } from "../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../hooks/common/useUIStateManagement";
import { UserProps } from "../../../../types/admin";
import { AllChatProps } from "../../../../types/chat";
import { ModalProjectProfile } from "./ModalProjectProfile";
import { UserProfile } from "./ModalUserProfile";

type ProjectProfileDialogsProps = {
    socket: Socket | null;
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    pmChat: AllChatProps;
    open: boolean;
    setOpen: (value: boolean) => void;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    zIndex?: number;
    focusSection?: "workingDays";
};

/** The project profile, with the member profile that opens from its member list. */
export const ProjectProfileDialogs = (props: ProjectProfileDialogsProps) => {
    const { useTEM, socket, myself, setMyself, pmChat, open, setOpen, useCM, useUISM, zIndex } =
        props;
    const [openUserProfile, setOpenUserProfile] = useState(false);
    const [avatarUserId, setAvatarUserId] = useState<string | undefined>(undefined);

    return (
        <>
            <ModalProjectProfile
                focusSection={props.focusSection}
                myself={myself}
                openModalProjectProfile={open}
                pmChat={pmChat}
                setAvatarUserId={setAvatarUserId}
                setMyself={setMyself}
                setOpenModalProjectProfile={setOpen}
                setOpenUserProfile={setOpenUserProfile}
                socket={socket}
                useCM={useCM}
                useTEM={useTEM}
                useUISM={useUISM}
                zIndex={zIndex}
            />

            {avatarUserId && (
                <UserProfile
                    isYou={false}
                    myself={myself}
                    openUserProfile={openUserProfile}
                    setMyself={setMyself}
                    setOpenUserProfile={setOpenUserProfile}
                    socket={socket}
                    useCM={useCM}
                    useUISM={useUISM}
                    zIndex={zIndex}
                    user={
                        // An invited guest is on no team's roster: the panel's own rows name them.
                        useTEM.teamMemberProfiles[avatarUserId] ?? rememberedPerson(avatarUserId)
                    }
                />
            )}
        </>
    );
};
