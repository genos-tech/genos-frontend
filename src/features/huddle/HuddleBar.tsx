import { useLayoutEffect, useRef, type ReactElement, type ReactNode } from "react";
import CloseFullscreenRoundedIcon from "@mui/icons-material/CloseFullscreenRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import { Box, Button } from "@mui/joy";
import { createPortal } from "react-dom";

import { useIsMobile } from "../../hooks/common/useIsMobile";
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import { callTime, useNow } from "./callClock";
import { ALONE_ENDS_MS, leave, rejoin, startSound, stayAlone } from "./callController";
import { isTouchScreen } from "./callKeys";
import { patchCall } from "./callStore";
import { Control, DeviceControls, LeaveControl } from "./HuddleControls";
import { HuddleFace } from "./HuddleFace";
import { useLineHost } from "./lineBesideDialogs";
import { MiniWindowControl } from "./MiniWindowControl";
import { SignalMarks } from "./SignalMarks";
import type { Call, DeviceName } from "./types";

/** Over every page and dialog, so nobody is in a call they cannot leave; under toasts (13500). */
export const HUDDLE_BAR_Z_INDEX = 13400;
/** Added to `--app-top-inset` in index.css: every page and dialog starts below the line. */
export const HUDDLE_BAR_HEIGHT_VAR = "--huddle-bar-h";

const ALONE_SAID_AFTER_MS = 60_000;
const REJOIN_AFTER_MS = 30_000;
const MAX_FACES = 3;

type Message = {
    text: string;
    warn?: boolean;
    action?: { label: string; onClick: () => void };
    onClose?: () => void;
};

const useMessage = (
    call: Call,
    now: number,
    onAllow: () => void,
    onToggle: (device: DeviceName) => void,
    mutedSpeech: boolean
): Message | null => {
    const { messages, problems, live, controls } = useTranslation(withHuddle).t.huddle;
    if (call.phase === "moved") {
        return {
            text: messages.moved,
            action: { label: messages.moveHere, onClick: rejoin },
            onClose: leave,
        };
    }
    if (call.phase === "reconnecting" || call.phase === "lost") {
        const isLong = call.brokenAt !== null && now - call.brokenAt >= REJOIN_AFTER_MS;
        return {
            text: call.retriesStopped ? messages.lostStopped : messages.lost,
            warn: true,
            action: isLong ? { label: messages.rejoin, onClick: rejoin } : undefined,
        };
    }
    if (call.phase === "connecting") return { text: messages.connecting };
    if (call.soundBlocked) {
        return {
            text: messages.soundBlocked,
            warn: true,
            action: { label: messages.soundOn, onClick: () => void startSound() },
        };
    }
    if (call.problem) {
        const { device, trouble } = call.problem;
        return {
            text: problems[device][trouble],
            warn: true,
            action:
                trouble === "blocked"
                    ? { label: messages.howToAllow, onClick: onAllow }
                    : { label: messages.tryAgain, onClick: () => onToggle(device) },
            onClose: () => patchCall({ problem: null }),
        };
    }
    if (mutedSpeech) {
        return {
            text: isTouchScreen() ? live.muted : live.mutedHold,
            warn: true,
            action: { label: controls.unmute, onClick: () => onToggle("microphone") },
        };
    }
    // I started it in a direct message, and nobody came yet (MIP-3895).
    const isAlone = call.aloneSince !== null && now - call.aloneSince < ALONE_SAID_AFTER_MS;
    if (call.ringingUntil && isAlone) {
        const text = now < call.ringingUntil ? messages.ringing : messages.noAnswer;
        return { text: fmt(text, { name: call.chatName }) };
    }
    if (call.aloneSince !== null && now - call.aloneSince >= ALONE_SAID_AFTER_MS) {
        const left = call.aloneSince + ALONE_ENDS_MS - now;
        return {
            text: fmt(messages.alone, { minutes: Math.max(1, Math.ceil(left / 60_000)) }),
            action: { label: messages.stay, onClick: () => void stayAlone() },
        };
    }
    return null;
};

const Row = ({ children }: { children: ReactNode }) => (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, minHeight: 48 }}>
        {children}
    </Box>
);

const MessageRow = ({ message }: { message: Message }) => {
    const { t } = useTranslation(withHuddle);
    return (
        <Row>
            <HeadsetMicRoundedIcon sx={{ fontSize: 18, flexShrink: 0, color: g.text.secondary }} />
            <Box sx={{ ...type("body-sm"), flex: 1, minWidth: 0, color: g.text.primary }}>
                {message.text}
            </Box>
            {message.action && (
                <Button
                    size="sm"
                    variant="outlined"
                    sx={{
                        flexShrink: 0,
                        "@media (pointer: coarse)": { minHeight: 44 },
                    }}
                    onClick={message.action.onClick}
                >
                    {message.action.label}
                </Button>
            )}
            {message.onClose && (
                <Control
                    icon={<CloseRoundedIcon />}
                    label={t.huddle.messages.close}
                    onClick={message.onClose}
                />
            )}
        </Row>
    );
};

type Props = {
    call: Call;
    onAllow: () => void;
    onToggle: (device: DeviceName) => void;
    /** I am speaking with the microphone off. */
    mutedSpeech?: boolean;
};

/**
 * The line at the top of every page while I am in a huddle (MIP-3532). It is fixed there and
 * measured: `--app-top-inset` grows by its height, so pages, sheets and dialogs move below it.
 */
export const HuddleBar = ({
    call,
    onAllow,
    onToggle,
    mutedSpeech = false,
}: Props): ReactElement => {
    const { t } = useTranslation(withHuddle);
    const words = t.huddle;
    const isMobile = useIsMobile();
    const now = useNow(true);
    const message = useMessage(call, now, onAllow, onToggle, mutedSpeech);
    const line = useRef<HTMLDivElement>(null);
    // Before the measuring below: the line has to be in the page to have a height.
    const host = useLineHost();

    useLayoutEffect(() => {
        const element = line.current;
        if (!element) return undefined;
        const root = document.documentElement;
        const publish = () =>
            root.style.setProperty(HUDDLE_BAR_HEIGHT_VAR, `${element.offsetHeight}px`);
        publish();
        const observer = new ResizeObserver(publish);
        observer.observe(element);
        return () => {
            observer.disconnect();
            root.style.removeProperty(HUDDLE_BAR_HEIGHT_VAR);
        };
    }, []);

    const isMoved = call.phase === "moved";
    const faces = [...call.people].sort((a, b) => Number(a.isMe) - Number(b.isMe));
    const more = faces.length - MAX_FACES;

    // One button opens and closes the full view, so that the focus can come back to it.
    const controls = isMoved ? null : (
        <>
            {!call.fullView && <DeviceControls call={call} short={isMobile} onToggle={onToggle} />}
            <MiniWindowControl />
            <Control
                icon={call.fullView ? <CloseFullscreenRoundedIcon /> : <OpenInFullRoundedIcon />}
                label={call.fullView ? words.controls.closeFull : words.controls.openFull}
                onClick={() => patchCall({ fullView: !call.fullView })}
            />
            {!call.fullView && <LeaveControl />}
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
            {message && <MessageRow message={message} />}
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
