/** Beside the faces in the full view: the call's chat, and what is put on the call (MIP-3960,
 *  MIP-3966). */
import { useState } from "react";
import { Box, Tab, TabList, TabPanel, Tabs } from "@mui/joy";

import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g } from "../../theme/tokens";
import { ChatTab } from "./chat/ChatTab";
import type { HuddleApp } from "./huddleApp";
import { TogetherTab } from "./together/TogetherTab";
import { useShared } from "./together/useShared";
import type { Call } from "./types";

const panel = { flex: 1, minHeight: 0, p: 0, pt: 1, flexDirection: "column" } as const;

export const HuddleSidePanel = ({ call, app }: { call: Call; app: HuddleApp }) => {
    const words = useTranslation(withHuddle).t.huddle;
    const [tab, setTab] = useState("chat");
    const shared = useShared(call);
    const hasTogether = shared.items !== null;
    const count = shared.items?.length ?? 0;
    const open = hasTogether ? tab : "chat";

    return (
        <Tabs
            aria-label={words.panel}
            component="aside"
            sx={{ flex: 1, minHeight: 0, minWidth: 0, background: "transparent" }}
            value={open}
            onChange={(_, value) => setTab(String(value))}
        >
            <TabList sx={{ flexShrink: 0, "& button": { flex: 1, minHeight: 36 } }}>
                <Tab value="chat">{words.chat.tab}</Tab>
                {hasTogether && (
                    <Tab value="together">
                        {words.together.tab}
                        {count > 0 && (
                            <Box
                                component="span"
                                sx={{ color: g.accent.text, marginInlineStart: "4px" }}
                            >
                                {count}
                            </Box>
                        )}
                    </Tab>
                )}
            </TabList>
            <TabPanel sx={{ ...panel, display: open === "chat" ? "flex" : "none" }} value="chat">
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
            {hasTogether && (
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
