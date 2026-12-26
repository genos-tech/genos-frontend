/**
 * The one row of controls under the call window. On a computer: microphone, camera, share, react
 * and leave, each with its word, and the lists of devices beside the first two. On a phone: five
 * buttons, with the rest under "More".
 */
import type { ReactNode } from "react";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";
import GroupRoundedIcon from "@mui/icons-material/GroupRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import PresentToAllRoundedIcon from "@mui/icons-material/PresentToAllRounded";
import WidgetsOutlinedIcon from "@mui/icons-material/WidgetsOutlined";
import { Box, Dropdown, IconButton, ListItemDecorator, MenuButton } from "@mui/joy";

import { MenuDivider, MenuRow, MenuSurface } from "../../components/ui/menu/MenuParts";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g, type } from "../../theme/tokens";
import { canShareScreen } from "./browserKind";
import { CALL_MENU_Z_INDEX, callMenu } from "./callMenu";
import { useSignals } from "./callSignals";
import { DeviceGroups, DeviceMenu } from "./DeviceMenu";
import { CameraControl, Control, LeaveControl, MicControl, ShareControl } from "./HuddleControls";
import { useHuddlePrefs } from "./prefs";
import { ReactMenu, SignalRows } from "./SignalControls";
import type { Call, DeviceName, PanelTab } from "./types";
import { useDevices } from "./useDevices";

/** A button with its word under it. The button says the same to a screen reader. */
const Captioned = ({ word, children }: { word: string; children: ReactNode }) => (
    <Box
        sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 0.5,
            minWidth: 72,
        }}
    >
        <Box sx={{ display: "flex", alignItems: "center" }}>{children}</Box>
        <Box
            sx={{
                ...type("body-xs"),
                color: g.text.secondary,
                textAlign: "center",
                maxWidth: 96,
                overflowWrap: "anywhere",
            }}
            aria-hidden
        >
            {word}
        </Box>
    </Box>
);

/** A dot on a button or a tab: something new is behind it. On a tab it stands beside the word. */
export const NewDot = ({
    children,
    on,
    beside,
}: {
    children: ReactNode;
    on: boolean;
    beside?: boolean;
}) => (
    <Box component="span" sx={{ position: "relative", display: "inline-flex" }}>
        {children}
        {on && (
            <Box
                data-testid="huddle-new"
                sx={{
                    position: "absolute",
                    top: beside ? 0 : 4,
                    insetInlineEnd: beside ? -6 : 4,
                    width: 8,
                    height: 8,
                    borderRadius: g.radius.full,
                    background: g.accent.solid,
                    pointerEvents: "none",
                }}
                aria-hidden
            />
        )}
    </Box>
);

export type PanelControl = {
    /** What shows beside the pictures; null while it is closed. */
    open: PanelTab | null;
    /** The tabs there are. */
    tabs: readonly PanelTab[];
    /** Something was said or put on the call that I have not seen. */
    hasNew: boolean;
    show: (tab: PanelTab | null) => void;
};

/** "More" on a phone: what a computer has in its row and beside its buttons. */
const MoreMenu = ({ call, panel, onToggle }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const canSend = useSignals((s) => s.canSend);
    const myHand = useSignals((s) => s.myHand);
    const { devices, refresh } = useDevices();
    const me = call.people.find((person) => person.isMe);
    const sharing = Boolean(me?.screen);
    const isConnected = call.phase === "connected";
    // As the button of a computer: what is on can be turned off while the call reconnects.
    const canToggleShare = isConnected || (call.phase === "reconnecting" && sharing);
    return (
        <Dropdown onOpenChange={(_, open) => open && refresh()}>
            <MenuButton
                slots={{ root: IconButton }}
                slotProps={{
                    root: {
                        "aria-label": words.controls.more,
                        variant: "plain",
                        sx: {
                            width: 48,
                            height: 48,
                            borderRadius: g.radius.full,
                            border: `1px solid ${g.border.default}`,
                            color: myHand ? g.accent.text : g.text.secondary,
                            background: myHand ? g.accent.subtle : "transparent",
                            "--Icon-color": "currentColor",
                            "&:focus-visible": focusRing,
                        },
                    },
                }}
            >
                <MoreHorizRoundedIcon sx={{ fontSize: 22 }} />
            </MenuButton>
            <MenuSurface placement="top" sx={callMenu} zIndex={CALL_MENU_Z_INDEX}>
                {canSend && (
                    <>
                        <SignalRows disabled={!isConnected} />
                        <MenuDivider />
                    </>
                )}
                {panel.tabs.includes("people") && panel.tabs.length > 1 && (
                    <MenuRow onClick={() => panel.show("people")}>
                        <ListItemDecorator>
                            <GroupRoundedIcon sx={{ fontSize: 18 }} />
                        </ListItemDecorator>
                        {words.invite.title}
                    </MenuRow>
                )}
                {panel.tabs.includes("together") && (
                    <MenuRow onClick={() => panel.show("together")}>
                        <ListItemDecorator>
                            <WidgetsOutlinedIcon sx={{ fontSize: 18 }} />
                        </ListItemDecorator>
                        {words.together.tab}
                    </MenuRow>
                )}
                {canShareScreen() && (
                    <MenuRow disabled={!canToggleShare} onClick={() => onToggle("screen")}>
                        <ListItemDecorator>
                            <PresentToAllRoundedIcon sx={{ fontSize: 18 }} />
                        </ListItemDecorator>
                        {sharing ? words.controls.stopShare : words.controls.share}
                    </MenuRow>
                )}
                <MenuDivider />
                <DeviceGroups device="microphone" devices={devices} />
                <MenuDivider />
                <DeviceGroups device="camera" devices={devices} />
            </MenuSurface>
        </Dropdown>
    );
};

type Props = {
    call: Call;
    panel: PanelControl;
    onToggle: (device: DeviceName) => void;
};

const bar = {
    display: "flex",
    justifyContent: "center",
    alignItems: "flex-start",
    pt: 1.25,
    px: 1,
    pb: "calc(10px + env(safe-area-inset-bottom, 0px))",
    borderTop: `1px solid ${g.border.default}`,
    background: g.surface.default,
} as const;

export const PhoneControls = ({ call, panel, onToggle }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    // The chat, where there is one; else the people.
    const first = panel.tabs[0];
    const name = first === "chat" ? words.chat.tab : words.invite.title;
    const isNew = panel.open === null && panel.hasNew;
    const label = isNew ? fmt(words.withNew, { name }) : name;
    return (
        <Box
            data-testid="huddle-controls"
            sx={{ ...bar, justifyContent: "space-evenly", gap: 0.5 }}
        >
            <MicControl call={call} round onToggle={onToggle} />
            <CameraControl call={call} round onToggle={onToggle} />
            <NewDot on={isNew}>
                <Control
                    icon={first === "chat" ? <ForumOutlinedIcon /> : <GroupRoundedIcon />}
                    label={label}
                    look={panel.open ? "on" : "plain"}
                    pressed={panel.open !== null}
                    round
                    onClick={() => panel.show(panel.open ? null : first)}
                />
            </NewDot>
            <MoreMenu call={call} panel={panel} onToggle={onToggle} />
            <LeaveControl round />
        </Box>
    );
};

export const ComputerControls = ({ call, onToggle }: Omit<Props, "panel">) => {
    const { controls, captions, live } = useTranslation(withHuddle).t.huddle;
    const canSend = useSignals((s) => s.canSend);
    const { background } = useHuddlePrefs();
    const me = call.people.find((person) => person.isMe);
    return (
        <Box data-testid="huddle-controls" sx={{ ...bar, gap: 1.5, flexWrap: "wrap" }}>
            <Captioned word={me?.micOn ? controls.mute : controls.unmute}>
                <MicControl call={call} round onToggle={onToggle} />
                <DeviceMenu device="microphone" />
            </Captioned>
            <Captioned word={captions.camera}>
                <CameraControl call={call} round onToggle={onToggle} />
                <DeviceMenu
                    busy={background !== "none" && call.backgroundStarting}
                    device="camera"
                />
            </Captioned>
            {canShareScreen() && (
                <Captioned word={me?.screen ? captions.stopShare : captions.share}>
                    <ShareControl call={call} round onToggle={onToggle} />
                </Captioned>
            )}
            {canSend && (
                <Captioned word={live.react}>
                    <ReactMenu disabled={call.phase !== "connected"} />
                </Captioned>
            )}
            <Captioned word={controls.leave}>
                <LeaveControl round />
            </Captioned>
        </Box>
    );
};
