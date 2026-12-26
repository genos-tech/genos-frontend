import { useRef } from "react";
import CloseFullscreenRoundedIcon from "@mui/icons-material/CloseFullscreenRounded";
import ViewSidebarOutlinedIcon from "@mui/icons-material/ViewSidebarOutlined";
import { Box } from "@mui/joy";

import { visuallyHidden } from "../../components/ui/a11y/visuallyHidden";
import { useIsMobile } from "../../hooks/common/useIsMobile";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import { callTime } from "./callClock";
import { NewDot, type PanelControl } from "./CallControls";
import type { CallMessage } from "./callMessage";
import { patchCall } from "./callStore";
import { Control } from "./HuddleControls";
import { HuddleMessage } from "./HuddleMessage";
import { MiniWindowControl } from "./MiniWindowControl";
import { CALL_HEADER_HEIGHT_VAR, usePublishedHeight } from "./publishedHeight";
import type { Call } from "./types";

type Props = {
    call: Call;
    now: number;
    message: CallMessage | null;
    /** The middle of the window says it already: here it is for screen readers only. */
    isSaidBelow: boolean;
    /** A dialog is open: the line above it stands in for this. */
    covered: boolean;
    /** The panel beside the pictures, where its button belongs up here. */
    panel?: PanelControl;
};

/** The top of the call window: whose call, how long, what it has to say, and the ways out. */
export const HuddleCallHeader = ({ call, now, message, isSaidBelow, covered, panel }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const isNew = panel?.open === null && panel.hasNew;
    const panelName = panel?.tabs.includes("chat") ? words.panel : words.invite.title;
    const isMobile = useIsMobile();
    const said = message && !(isSaidBelow && message.kind === "ringing") ? message : null;
    const status = (
        <Box
            aria-live="polite"
            role="status"
            sx={said ? { flex: 1, minWidth: 0 } : visuallyHidden}
        >
            {said ? <HuddleMessage message={said} /> : message?.text}
        </Box>
    );
    const header = useRef<HTMLElement>(null);
    usePublishedHeight(header, CALL_HEADER_HEIGHT_VAR);
    // A phone has no room for a message beside the name: it gets its own row. It stays there with
    // nothing to say, so that what comes next is read out.
    const isBelow = isMobile;
    return (
        <Box
            ref={header}
            component="header"
            sx={{
                flexShrink: 0,
                paddingInline: "12px 10px",
                background: said?.warn ? g.warning.subtle : g.surface.default,
                borderBottom: `1px solid ${g.border.default}`,
                // Kept in the page, so the keyboard can come back to where it was.
                opacity: covered ? 0 : 1,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minHeight: 48 }}>
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "baseline",
                        gap: 1,
                        minWidth: 0,
                        flex: said && !isBelow ? "0 1 auto" : 1,
                        maxWidth: said && !isBelow ? "40%" : undefined,
                    }}
                >
                    <Box
                        component="h2"
                        sx={{
                            ...type("title-sm"),
                            m: 0,
                            color: g.text.primary,
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        <bdi>{call.chatName}</bdi>
                    </Box>
                    {call.joinedAt !== null && (
                        <Box
                            component="span"
                            role="timer"
                            sx={{
                                ...type("body-xs"),
                                color: g.text.secondary,
                                fontVariantNumeric: "tabular-nums",
                            }}
                        >
                            {callTime(now - call.joinedAt)}
                        </Box>
                    )}
                </Box>
                {!isBelow && status}
                <Box sx={{ display: "flex", gap: 0.5, flexShrink: 0 }}>
                    {panel && (
                        <NewDot on={isNew}>
                            <Control
                                icon={<ViewSidebarOutlinedIcon />}
                                look={panel.open ? "on" : "plain"}
                                pressed={panel.open !== null}
                                label={isNew ? fmt(words.withNew, { name: panelName }) : panelName}
                                onClick={() => panel.show(panel.open ? null : panel.tabs[0])}
                            />
                        </NewDot>
                    )}
                    <MiniWindowControl />
                    <Control
                        icon={<CloseFullscreenRoundedIcon />}
                        label={words.controls.minimize}
                        onClick={() => patchCall({ window: "bar" })}
                    />
                </Box>
            </Box>
            {isBelow && status}
        </Box>
    );
};
