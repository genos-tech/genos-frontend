/** Beside the faces in the call window, one panel with a tab each: the call's chat (MIP-3960), the
 *  people (MIP-3965) and what is put on the call (MIP-3966). */
import { Box, Tab, TabList, TabPanel, Tabs } from "@mui/joy";

import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g } from "../../theme/tokens";
import { NewDot } from "./CallControls";
import { ChatTab } from "./chat/ChatTab";
import type { HuddleApp } from "./huddleApp";
import { HuddlePeople } from "./HuddlePeople";
import { TogetherTab } from "./together/TogetherTab";
import type { Shared } from "./together/useShared";
import type { Call, PanelTab } from "./types";

const panel = { flex: 1, minHeight: 0, p: 0, pt: 1, flexDirection: "column" } as const;

type Props = {
    call: Call;
    /** Without it there is the list of people only. */
    app: HuddleApp | null;
    open: PanelTab;
    tabs: readonly PanelTab[];
    shared: Shared;
    /** Messages of the chat that I have not read. */
    unread: boolean;
    /** Something somebody else put on the call that I have not looked at. */
    newThing: boolean;
    onTab: (tab: PanelTab) => void;
};

export const HuddleSidePanel = ({
    call,
    app,
    open,
    tabs,
    shared,
    unread,
    newThing,
    onTab,
}: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const names = {
        chat: words.chat.tab,
        people: words.invite.title,
        together: words.together.tab,
    };
    const counts = { chat: 0, people: call.people.length, together: shared.items?.length ?? 0 };
    const dotted = { chat: open !== "chat" && unread, people: false, together: newThing };

    return (
        <Tabs
            aria-label={words.panel}
            component="aside"
            sx={{ flex: 1, minHeight: 0, minWidth: 0, background: "transparent" }}
            value={open}
            onChange={(_, value) => onTab(value as PanelTab)}
        >
            <TabList
                sx={{
                    flexShrink: 0,
                    "& button": {
                        flex: 1,
                        minHeight: 36,
                        px: 0.5,
                        "@media (pointer: coarse)": { minHeight: 44 },
                    },
                }}
            >
                {tabs.map((tab) => (
                    <Tab
                        key={tab}
                        aria-label={
                            dotted[tab] ? fmt(words.withNew, { name: names[tab] }) : undefined
                        }
                        value={tab}
                    >
                        <NewDot beside on={dotted[tab]}>
                            <Box component="span" sx={{ px: 0.5 }}>
                                {names[tab]}
                                {counts[tab] > 0 && (
                                    <Box
                                        component="span"
                                        sx={{ color: g.accent.text, marginInlineStart: "4px" }}
                                    >
                                        {counts[tab]}
                                    </Box>
                                )}
                            </Box>
                        </NewDot>
                    </Tab>
                ))}
            </TabList>
            {app && (
                <TabPanel
                    sx={{ ...panel, display: open === "chat" ? "flex" : "none" }}
                    value="chat"
                >
                    {/* Only while it is looked at: what is not shown is not read. */}
                    {open === "chat" && (
                        <ChatTab
                            key={call.channelId}
                            app={app}
                            channelId={call.channelId}
                            chatName={call.chatName}
                        />
                    )}
                </TabPanel>
            )}
            <TabPanel
                value="people"
                sx={{
                    ...panel,
                    overflowY: "auto",
                    display: open === "people" ? "flex" : "none",
                }}
            >
                {open === "people" && <HuddlePeople call={call} />}
            </TabPanel>
            {app && tabs.includes("together") && (
                <TabPanel
                    sx={{ ...panel, display: open === "together" ? "flex" : "none" }}
                    value="together"
                >
                    <TogetherTab app={app} shared={shared} />
                </TabPanel>
            )}
        </Tabs>
    );
};
