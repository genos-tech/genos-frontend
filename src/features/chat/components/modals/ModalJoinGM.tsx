import React, { useEffect, useRef, useState } from "react";
import GroupsIcon from "@mui/icons-material/Groups";
import LockOutlineIcon from "@mui/icons-material/LockOutline";
import SendIcon from "@mui/icons-material/Send";
import { Alert, Box, Button, Typography } from "@mui/joy";
import { Socket } from "socket.io-client";

import { ModalFrame } from "../../../../components/ui/modal/ModalFrame";
import { useBusyAction } from "../../../../hooks/common/useBusyAction";
import { getMessages, useTranslation } from "../../../../i18n";
import { sendJoinRequest } from "../../../../services/sendJoinRequest";
import { g } from "../../../../theme/tokens";

const disableOpenJoinGMParams = {
    flag: false,
    chatId: "",
    chatName: "",
};

type Props = {
    socket: Socket | null;
    openJoinGM: {
        flag: boolean;
        chatId: string;
        chatName: string;
    };
    setOpenJoinGM: (value: { flag: boolean; chatId: string; chatName: string }) => void;
};
export const ModalJoinGM: React.FC<Props> = ({ socket, openJoinGM, setOpenJoinGM }) => {
    const { t } = useTranslation();
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // The dialog the answer belongs to: closing it (or opening another) drops a late answer.
    const openRef = useRef(0);
    const joinAction = useBusyAction();
    const { release } = joinAction;
    useEffect(() => {
        openRef.current += 1;
        setErrorMessage(null);
        release();
    }, [openJoinGM.flag, openJoinGM.chatId, release]);

    async function joinGM(): Promise<void> {
        const msgs = getMessages();
        try {
            if (socket !== null) {
                const opened = openRef.current;
                setErrorMessage(null);
                const result = await sendJoinRequest(socket, "join_gm_request", {
                    joiningGMId: openJoinGM.chatId,
                    joiningGMName: openJoinGM.chatName,
                });
                if (opened !== openRef.current) return;
                if (result === "sent") {
                    setOpenJoinGM(disableOpenJoinGMParams);
                } else {
                    setErrorMessage(msgs.common.profileEdit.claimError);
                }
            } else {
                const err_msg: string = msgs.chat.modals.joinGM.socketNotFound;
                console.error(err_msg);
                setErrorMessage(err_msg);
                throw new Error(err_msg);
            }
        } catch (error) {
            const err_msg = `${error}`;
            console.error(err_msg);
            setErrorMessage(err_msg);
        }
    }

    const handleJoinGM = () => {
        void joinAction.run(joinGM);
    };

    return (
        <ModalFrame
            icon={<GroupsIcon sx={{ color: g.accent.text }} />}
            open={openJoinGM.flag}
            size="sm"
            title={t.chat.modals.joinGM.requestToJoin}
            zIndex={10010}
            actions={
                <>
                    <Button
                        color="neutral"
                        variant="plain"
                        onClick={() => setOpenJoinGM(disableOpenJoinGMParams)}
                    >
                        {t.chat.modals.joinGM.cancel}
                    </Button>
                    <Button
                        endDecorator={<SendIcon sx={{ fontSize: 16 }} />}
                        loading={joinAction.busy}
                        onClick={handleJoinGM}
                    >
                        {t.chat.modals.joinGM.sendRequest}
                    </Button>
                </>
            }
            onClose={() => setOpenJoinGM(disableOpenJoinGMParams)}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                <LockOutlineIcon sx={{ color: g.text.tertiary, fontSize: 16 }} />
                <Typography
                    level="body-xs"
                    sx={{
                        color: g.text.secondary,
                        textTransform: "uppercase",
                        letterSpacing: "0.1em",
                    }}
                >
                    {t.chat.modals.joinGM.privateGroupLabel}
                </Typography>
            </Box>

            <Typography
                level="title-lg"
                sx={{ color: g.text.primary, mb: 1, overflowWrap: "anywhere" }}
            >
                {openJoinGM.chatName}
            </Typography>

            {/* Error Alert */}
            {errorMessage && (
                <Alert color="danger" sx={{ mt: 1 }}>
                    {errorMessage}
                </Alert>
            )}
        </ModalFrame>
    );
};
