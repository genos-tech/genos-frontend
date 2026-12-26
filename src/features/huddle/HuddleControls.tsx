import { useContext, type ReactElement, type Ref } from "react";
import CallEndRoundedIcon from "@mui/icons-material/CallEndRounded";
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import PresentToAllRoundedIcon from "@mui/icons-material/PresentToAllRounded";
import VideocamOffRoundedIcon from "@mui/icons-material/VideocamOffRounded";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import { Box, IconButton } from "@mui/joy";

import { AppTooltip, TooltipHoldContext } from "../../components/ui/AppTooltip";
import { TOUCH_TARGET } from "../../components/ui/touchTargets";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g } from "../../theme/tokens";
import { canBlur, canShareScreen } from "./browserKind";
import { leave } from "./callController";
import { CAMERA_SHORTCUT, isTouchScreen, MIC_SHORTCUT, shortcutLabel } from "./callKeys";
import { DeviceMenu } from "./DeviceMenu";
import type { Call, DeviceName } from "./types";

type ControlProps = {
    label: string;
    icon: ReactElement;
    onClick: () => void;
    /** `on`: running now. `off`: the others do not hear me. `end`: leaves the call. */
    look?: "plain" | "on" | "off" | "end";
    /** The big round ones under the call window. */
    round?: boolean;
    disabled?: boolean;
    ref?: Ref<HTMLButtonElement>;
    /** The keys that do the same, shown in the tooltip. */
    keys?: string;
    /** Said after the keys in the tooltip. */
    hint?: string;
    loading?: boolean;
};

const LOOKS = {
    plain: { color: g.text.secondary, background: "transparent" },
    on: { color: g.accent.text, background: g.accent.subtle },
    off: { color: g.danger.text, background: "transparent" },
    end: { color: g.danger.solidFg, background: g.danger.solid },
} as const;

export const Control = ({
    label,
    icon,
    onClick,
    look = "plain",
    round,
    disabled,
    ref,
    keys,
    hint,
    loading,
}: ControlProps) => {
    // Held where a tooltip would open in another document (the mini window): the browser's own.
    const held = useContext(TooltipHoldContext);
    const title = [label, keys && shortcutLabel(keys), hint].filter(Boolean).join(" · ");
    return (
        <AppTooltip size="sm" title={title}>
            <IconButton
                ref={ref}
                aria-keyshortcuts={keys}
                aria-label={label}
                disabled={disabled}
                loading={loading}
                size="sm"
                title={held ? title : undefined}
                variant="plain"
                sx={{
                    "--Icon-color": "currentColor",
                    "--Icon-fontSize": round ? "22px" : "18px",
                    flexShrink: 0,
                    width: round ? 48 : 32,
                    height: round ? 48 : 32,
                    borderRadius: round ? g.radius.full : g.radius.sm,
                    border: round && look !== "end" ? `1px solid ${g.border.default}` : "none",
                    ...LOOKS[look],
                    "&:hover": {
                        ...LOOKS[look],
                        ...(look === "end"
                            ? { filter: "brightness(0.92)" }
                            : { background: g.hover }),
                    },
                    "&:focus-visible": focusRing,
                    ...(round
                        ? {}
                        : {
                              "@media (pointer: coarse)": {
                                  width: TOUCH_TARGET,
                                  height: TOUCH_TARGET,
                              },
                          }),
                }}
                onClick={onClick}
            >
                {icon}
            </IconButton>
        </AppTooltip>
    );
};

type Props = {
    call: Call;
    round?: boolean;
    /** A phone's line keeps the microphone and "Leave"; the rest is in the call window. */
    short?: boolean;
    /** The mini window: a screen is shared from the page itself. */
    noShare?: boolean;
    onToggle: (device: DeviceName) => void;
};

export const DeviceControls = ({ call, round, short, noShare, onToggle }: Props) => {
    const { controls: words, live } = useTranslation(withHuddle).t.huddle;
    const me = call.people.find((person) => person.isMe);
    const { background } = useHuddlePrefs();
    const blur = background === "blur";
    // Nothing to switch before the others can hear me, nor while the connection is gone. While it is
    // mended they may still hear and see me: what is on can be turned off.
    const isLocked = (isOn: boolean) =>
        !me || !(call.phase === "connected" || (call.phase === "reconnecting" && isOn));
    const micOn = me?.micOn ?? false;
    const camera = Boolean(me?.camera);
    const screen = Boolean(me?.screen);
    return (
        <>
            <Box sx={{ display: "flex" }}>
                <Control
                    disabled={isLocked(micOn)}
                    hint={micOn || isTouchScreen() ? undefined : live.holdSpace}
                    icon={micOn ? <MicRoundedIcon /> : <MicOffRoundedIcon />}
                    keys={MIC_SHORTCUT}
                    label={micOn ? words.mute : words.unmute}
                    look={micOn || isLocked(micOn) ? "plain" : "off"}
                    round={round}
                    onClick={() => onToggle("microphone")}
                />
                {round && <DeviceMenu device="microphone" />}
            </Box>
            {!short && (
                <Box sx={{ display: "flex" }}>
                    <Control
                        disabled={isLocked(camera)}
                        icon={camera ? <VideocamRoundedIcon /> : <VideocamOffRoundedIcon />}
                        keys={CAMERA_SHORTCUT}
                        label={camera ? words.cameraOff : words.cameraOn}
                        look={camera ? "on" : "plain"}
                        round={round}
                        onClick={() => onToggle("camera")}
                    />
                    {round && <DeviceMenu device="camera" />}
                </Box>
            )}
            {!short && !noShare && canShareScreen() && (
                <Control
                    disabled={isLocked(screen)}
                    icon={<PresentToAllRoundedIcon />}
                    label={screen ? words.stopShare : words.share}
                    look={screen ? "on" : "plain"}
                    round={round}
                    onClick={() => onToggle("screen")}
                />
            )}
        </>
    );
};

export const LeaveControl = ({ round }: { round?: boolean }) => {
    const words = useTranslation(withHuddle).t.huddle.controls;
    return (
        <Control
            icon={<CallEndRoundedIcon />}
            label={words.leave}
            look="end"
            round={round}
            onClick={leave}
        />
    );
};
