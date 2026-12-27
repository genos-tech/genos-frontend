import { useEffect, useRef, type ReactElement, type ReactNode } from "react";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import { Box } from "@mui/joy";
import { createPortal } from "react-dom";

import { useIsMobile } from "../../hooks/common/useIsMobile";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import { callTime, useNow } from "./callClock";
import { useCallMessage, type CallActions } from "./callMessage";
import { patchCall } from "./callStore";
import { Control, DeviceControls, LeaveControl } from "./HuddleControls";
import { HuddleFace } from "./HuddleFace";
import { HuddleMessage } from "./HuddleMessage";
import { HUDDLE_BAR_Z_INDEX } from "./layers";
import { useLineHost } from "./lineBesideDialogs";
import { takeLineFocus } from "./lineFocus";
import { MiniWindowControl } from "./MiniWindowControl";
import { usePublishedHeight } from "./publishedHeight";
import { SignalMarks } from "./SignalMarks";
import type { Call } from "./types";

/** Over every page and dialog, so nobody is in a call they cannot leave; under toasts (13500). */
/** Added to `--app-top-inset` in index.css: every page and dialog starts below the line. */
export const HUDDLE_BAR_HEIGHT_VAR = "--huddle-bar-h";

const MAX_FACES = 3;

const Row = ({ children }: { children: ReactNode }) => (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, minHeight: 48 }}>
        {children}
    </Box>
);

type Props = CallActions & {
    call: Call;
    /** Drawn over a dialog that covers the call window: mute and leave stay in reach. */
    overDialog?: boolean;
};

/**
 * The line at the top of every page while my call is minimized (MIP-3532). It is fixed there and
 * measured: `--app-top-inset` grows by its height, so pages, sheets and dialogs move below it.
 */
export const HuddleBar = ({
    call,
    overDialog,
    mutedSpeech,
    onAllow,
    onToggle,
}: Props): ReactElement => {
    const { t } = useTranslation(withHuddle);
    const words = t.huddle;
    const isMobile = useIsMobile();
    const now = useNow(true);
    const message = useCallMessage(call, now, {
        mutedSpeech,
        onAllow,
        onToggle,
        noTalkKey: true,
    });
    const line = useRef<HTMLDivElement>(null);
    const openButton = useRef<HTMLButtonElement>(null);
    // Before the measuring below: the line has to be in the page to have a height.
    const host = useLineHost();

    usePublishedHeight(line, HUDDLE_BAR_HEIGHT_VAR);

    useEffect(() => takeLineFocus(openButton.current), []);

    const isMoved = call.phase === "moved";
    const faces = [...call.people].sort((a, b) => Number(a.isMe) - Number(b.isMe));
    const more = faces.length - MAX_FACES;

    const controls = isMoved ? null : (
        <>
            <DeviceControls call={call} short={isMobile} noTalkKey onToggle={onToggle} />
            {!overDialog && (
                <>
                    <MiniWindowControl />
                    <Control
                        ref={openButton}
                        icon={<OpenInFullRoundedIcon />}
                        label={words.controls.openCall}
                        onClick={() => patchCall({ window: "call" })}
                    />
                </>
            )}
            <LeaveControl />
        </>
    );

    const who = (
        <>
            <Box
                aria-label={fmt(words.people.inHuddle, { count: faces.length })}
                role="img"
                sx={{ display: "flex", "& > * + *": { marginInlineStart: "-6px" } }}
            >
                {faces.slice(0, MAX_FACES).map((person) => (
                    <Box key={person.id} sx={{ position: "relative", display: "flex" }}>
                        <HuddleFace size="sm" speaking={person.speaking} userId={person.userId} />
                        <SignalMarks person={person} small />
                    </Box>
                ))}
            </Box>
            {more > 0 && (
                <Box dir="ltr" sx={{ ...type("body-xs"), color: g.text.secondary }}>
                    +{more}
                </Box>
            )}
            <Box
                sx={{
                    ...type("body-sm"),
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    alignItems: "baseline",
                    gap: 1,
                }}
            >
                <Box
                    component="span"
                    sx={{
                        fontWeight: 500,
                        color: g.text.primary,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        display: { xs: "none", md: "block" },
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
        </>
    );
    // A phone has no room for a message beside the controls: it gets its own row.
    const isBelow = isMobile && !isMoved;
    const status = (
        <Box
            aria-live="polite"
            role="status"
            sx={message ? { flex: 1, minWidth: 0 } : { position: "absolute" }}
        >
            {message && <HuddleMessage message={message} />}
        </Box>
    );

    return createPortal(
        <Box
            aria-label={fmt(words.region, { chat: call.chatName })}
            component="section"
            data-testid="huddle-bar"
            sx={{
                position: "fixed",
                insetInline: 0,
                // Below the window strip of the Mac app (index.css); 0 everywhere else.
                top: "var(--window-strip-h, 0px)",
                zIndex: HUDDLE_BAR_Z_INDEX,
                pt: "env(safe-area-inset-top, 0px)",
                background: g.surface.default,
            }}
        >
            <Box
                ref={line}
                sx={{
                    boxSizing: "border-box",
                    background: message?.warn ? g.warning.subtle : g.accent.subtle,
                    borderBottom: `1px solid ${g.border.default}`,
                    paddingInline: "12px 10px",
                }}
            >
                {/* The controls keep their place in here whatever is said, and with it the focus. */}
                <Row>
                    {(!message || isBelow) && who}
                    {!isBelow && status}
                    {controls}
                </Row>
                {isBelow && status}
            </Box>
        </Box>,
        host
    );
};
