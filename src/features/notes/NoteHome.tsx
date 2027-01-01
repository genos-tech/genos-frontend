import { Box, Sheet } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Panel, PanelGroup } from "react-resizable-panels";
import { Socket } from "socket.io-client";

import { ListPaneFrame } from "../../components/layout/listPane/ListPaneFrame";
import { useListPane } from "../../components/layout/listPane/useListPane";
import { ResizeHandle } from "../../components/ui/ResizeHandle";
import { LayoutStyles } from "../../components/ui/styles/commonStyle";
import { useAuth } from "../../context/authState";
import { ChatManagementState } from "../../hooks/chats/useChatManagement";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { ProjectManagementState } from "../../hooks/common/useProjectManagement";
import { TeamManagementState } from "../../hooks/common/useTeamManagement";
import { UIStateManagementState } from "../../hooks/common/useUIStateManagement";
import { InboxManagementState } from "../../hooks/inbox/useInboxManagement";
import { NoteManagementState } from "../../hooks/notes/useNoteManagement";
import { SprintMilestoneManagementState } from "../../hooks/tasks/useSprintMilestoneManagement";
import { TaskManagementState } from "../../hooks/tasks/useTaskManagement";
import { UserProps } from "../../types/admin";
import { inWebPart } from "../webPart/webPart";
import { NoteContentRenderer } from "./common/components/NoteContentRenderer";
import { NoteSidebar } from "./common/components/NoteSidebar";
import { NoteUnreadProvider } from "./common/context/NoteUnreadContext";
import { useCaptureNoteTarget } from "./common/hooks/useCaptureNoteTarget";
import { useNoteMentionUnread } from "./common/hooks/useNoteMentionUnread";
import { useNoteRouting } from "./common/hooks/useNoteRouting";
import { SidebarRevealContext } from "./common/utils/sidebarReveal";
import { useDecisionsPage } from "./decisions/useDecisionsPage";
import { MobileNoteHome } from "./MobileNoteHome";
import { TaskPreviewPanel } from "./task-notes/components/TaskPreviewPanel";

type NoteHomeProps = {
    useTEM: TeamManagementState;
    socket: Socket | null;
    myself: UserProps;
    setMyself: (me: UserProps) => void;
    useUISM: UIStateManagementState;
    useIM: InboxManagementState;
    usePM: ProjectManagementState;
    useNM: NoteManagementState;
    useCM: ChatManagementState;
    useTM: TaskManagementState;
    useSM: SprintMilestoneManagementState;
    // False while this Home is kept mounted but hidden (keep-alive). Threaded
    // into useNoteRouting so a backgrounded Notes Home doesn't hijack the URL.
    isActiveRoute: boolean;
};
export const NoteHome = (props: NoteHomeProps) => {
    const {
        useTEM,
        socket,
        myself,
        setMyself,
        useUISM,
        useNM,
        useCM,
        usePM,
        useTM,
        useSM,
        isActiveRoute,
    } = props;

    // URL-based routing for notes
    useNoteRouting({ useNM, isActiveRoute });
    // A link to one block or comment of a note (MIP-146).
    useCaptureNoteTarget(isActiveRoute);

    const { accessToken } = useAuth();
    // Unread @mention state for notes (per-note dots + the "Unread"
    // sidebar section + mark-read-on-open). Derived from the activity feed.
    const noteUnread = useNoteMentionUnread(useCM, myself, accessToken);

    const { mode } = useColorScheme();
    const isMobile = useIsMobile();

    const ls = mode === "dark" ? LayoutStyles.dark : LayoutStyles.light;
    const listPane = useListPane("notes");

    // The Decisions list (MIP-4235), an address of its own in the Notes page.
    const onPhone = isMobile || inWebPart();
    const decisions = useDecisionsPage({ myself, useNM, isActiveRoute, onBack: onPhone });

    const noteContentBox = {
        px: 1,
        height: "var(--app-vh)",
    };

    // One panel identity now that the Home dashboard is gone; the
    // former id="2" branch existed only to give Home its own
    // react-resizable-panels layout slot.
    const renderMainContent = () => {
        return (
            <Panel id={"3"} maxSize={listPane.hidden ? 100 : 85} minSize={35} order={3}>
                <Box sx={noteContentBox}>
                    {/* Hidden, not removed, under the Decisions list: the editors stay warm. */}
                    <Box sx={{ display: decisions.open ? "none" : "contents" }}>
                        <NoteContentRenderer
                            myself={myself}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={useCM}
                            useNM={useNM}
                            usePM={usePM}
                            useTEM={useTEM}
                            useTM={useTM}
                            useUISM={useUISM}
                        />
                    </Box>
                    {decisions.view}
                </Box>
            </Panel>
        );
    };

    return (
        <NoteUnreadProvider value={noteUnread}>
            <Box sx={LayoutStyles.outerWrapper}>
                <Sheet sx={ls.serviceSurface}>
                    {onPhone ? (
                        <MobileNoteHome
                            decisions={decisions}
                            myself={myself}
                            setMyself={setMyself}
                            socket={socket}
                            useCM={useCM}
                            useNM={useNM}
                            usePM={usePM}
                            useSM={useSM}
                            useTEM={useTEM}
                            useTM={useTM}
                            useUISM={useUISM}
                        />
                    ) : (
                        <SidebarRevealContext.Provider value>
                            <ListPaneFrame pane={listPane}>
                                <PanelGroup direction="horizontal" style={{ flex: 1 }}>
                                    <Panel
                                        id={"1"}
                                        maxSize={25}
                                        minSize={10}
                                        order={1}
                                        {...listPane.panelProps}
                                    >
                                        <Box sx={ls.sidebarPanel}>
                                            <NoteSidebar
                                                myself={myself}
                                                setMyself={setMyself}
                                                socket={socket}
                                                useCM={useCM}
                                                useNM={useNM}
                                                useTEM={useTEM}
                                                useUISM={useUISM}
                                            />
                                        </Box>
                                    </Panel>

                                    <ResizeHandle />

                                    {renderMainContent()}

                                    <TaskPreviewPanel
                                        myself={myself}
                                        setMyself={setMyself}
                                        socket={socket}
                                        useCM={useCM}
                                        useNM={useNM}
                                        usePM={usePM}
                                        useSM={useSM}
                                        useTEM={useTEM}
                                        useTM={useTM}
                                        useUISM={useUISM}
                                    />
                                </PanelGroup>
                            </ListPaneFrame>
                        </SidebarRevealContext.Provider>
                    )}
                </Sheet>
            </Box>
        </NoteUnreadProvider>
    );
};
