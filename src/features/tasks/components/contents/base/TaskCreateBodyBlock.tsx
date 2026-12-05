import { PartialBlock } from "@blocknote/core";
import { Box, Stack } from "@mui/joy";
import { Socket } from "socket.io-client";

import { BnTaskPreview } from "../../../../../components/editors/bnTaskPreview";
import { ChatManagementState } from "../../../../../hooks/chats/useChatManagement";
import { TeamManagementState } from "../../../../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../../../../hooks/common/useUIStateManagement";
import { UserProps } from "../../../../../types/admin";

type TaskCreateBodyBlockProps = {
    useTEM: TeamManagementState;
    myself: UserProps;
    setMyself: (value: UserProps) => void;
    socket: Socket | null;
    taskId: number;
    body: PartialBlock[] | null;
    setBody: (value: PartialBlock[]) => void;
    useCM: ChatManagementState;
    useUISM: UIStateManagementState;
    onEditorReady?: (editor: unknown) => void;
};
export const TaskCreateBodyBlock = (props: TaskCreateBodyBlockProps) => {
    const {
        useTEM,
        myself,
        setMyself,
        socket,
        taskId,
        body,
        setBody,
        useCM,
        useUISM,
        onEditorReady,
    } = props;
    return (
        <Stack direction={"column"} sx={{ width: "100%" }}>
            <Box sx={{ mt: 2 }}>
                <div className="md-content">
                    <BnTaskPreview
                        body={body || []}
                        isNewTask={true}
                        myself={myself}
                        setBody={setBody}
                        setMyself={setMyself}
                        socket={socket}
                        taskId={taskId}
                        useCM={useCM}
                        useTEM={useTEM}
                        useUISM={useUISM}
                        onEditorReady={onEditorReady}
                    />
                </div>
            </Box>
        </Stack>
    );
};
