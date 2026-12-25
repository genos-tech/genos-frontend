/** "Check before you join" (MIP-3896): my picture, my voice and which devices, before I am in. */
import { ReactNode, useState } from "react";
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import VideocamOffRoundedIcon from "@mui/icons-material/VideocamOffRounded";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import { Box, Button, IconButton } from "@mui/joy";

import { toast } from "../../components/ui/feedback/toastStore";
import { ModalFrame } from "../../components/ui/modal/ModalFrame";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import { enter } from "./callController";
import { setCallState } from "./callStore";
import { CameraPicture, DeviceSelect, MicLevel } from "./deviceParts";
import { HUDDLE_BAR_Z_INDEX } from "./HuddleBar";
import { liveHuddleIn } from "./liveHuddles";
import { saveHuddlePrefs, useHuddlePrefs } from "./prefs";
import { useDevices, useStream } from "./useDevices";

/** Under the call line, so a call that runs stays in reach; over everything else. */
const Z_INDEX = HUDDLE_BAR_Z_INDEX - 1;

type Props = { channelId: string; chatName: string };

export const HuddlePreview = ({ channelId, chatName }: Props) => {
    const words = useTranslation(withHuddle).t.huddle;
    const prefs = useHuddlePrefs();
    const [microphone, setMicrophone] = useState(prefs.joinMicrophone);
    const [camera, setCamera] = useState(prefs.joinCamera);
    const { devices, refresh } = useDevices();
    const voice = useStream("audio", microphone, prefs.microphone, prefs.noiseRemoval, refresh);
    const picture = useStream("video", camera, prefs.camera, false, refresh);
    const close = () => setCallState({ preview: null });
    // Came to join a call that runs: if it ends meanwhile, "Join" does not start a new one.
    const [wasLive] = useState(() => liveHuddleIn(channelId) !== undefined);
    const join = () => {
        if (wasLive && !liveHuddleIn(channelId)) {
            toast.neutral(words.over.ended, { id: "huddle" });
            close();
            return;
        }
        void enter(channelId, chatName, { microphone, camera });
    };
    const trouble =
        (microphone && voice.trouble && words.problems.microphone[voice.trouble]) ||
        (camera && picture.trouble && words.problems.camera[picture.trouble]);

    const toggle = (isOn: boolean, label: string, icon: ReactNode, flip: () => void) => (
        <IconButton
            aria-label={label}
            color={isOn ? "primary" : "neutral"}
            size="md"
            sx={{ flexShrink: 0 }}
            title={label}
            variant={isOn ? "soft" : "outlined"}
            onClick={flip}
        >
            {icon}
        </IconButton>
    );

    return (
        <ModalFrame
            size="sm"
            title={words.preview.title}
            zIndex={Z_INDEX}
            actions={
                <>
                    <Button color="neutral" size="sm" variant="plain" onClick={close}>
                        {words.preview.cancel}
                    </Button>
                    <Button size="sm" onClick={join}>
                        {words.preview.join}
                    </Button>
                </>
            }
            open
            onClose={close}
        >
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                <Box sx={{ ...type("body-md"), color: g.text.secondary }}>
                    <bdi>{chatName}</bdi>
                </Box>
                <Box
                    sx={{
                        aspectRatio: "16 / 9",
                        borderRadius: g.radius.lg,
                        background: g.hover,
                        overflow: "hidden",
                        display: "grid",
                        placeItems: "center",
                        ...type("body-sm"),
                        color: g.text.secondary,
                    }}
                >
                    {picture.stream ? (
                        <CameraPicture label={words.settings.camera} stream={picture.stream} />
                    ) : (
                        !camera && words.preview.cameraOff
                    )}
                </Box>
                {voice.stream ? (
                    <MicLevel label={words.settings.micLevel} stream={voice.stream} />
                ) : (
                    <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                        {!microphone && words.preview.micOff}
                    </Box>
                )}
                <Box aria-live="polite" sx={{ ...type("body-sm"), color: g.danger.text }}>
                    {trouble}
                </Box>
                {/* Each device beside its own on and off, so the two lists are told apart. */}
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    {toggle(
                        microphone,
                        microphone ? words.controls.mute : words.controls.unmute,
                        microphone ? <MicRoundedIcon /> : <MicOffRoundedIcon />,
                        () => setMicrophone(!microphone)
                    )}
                    <DeviceSelect
                        devices={devices}
                        kind="audioinput"
                        label={words.settings.microphone}
                        listZIndex={Z_INDEX + 1}
                        systemDefault={words.settings.systemDefault}
                        value={prefs.microphone}
                        onChange={(id) => saveHuddlePrefs({ microphone: id })}
                    />
                </Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    {toggle(
                        camera,
                        camera ? words.controls.cameraOff : words.controls.cameraOn,
                        camera ? <VideocamRoundedIcon /> : <VideocamOffRoundedIcon />,
                        () => setCamera(!camera)
                    )}
                    <DeviceSelect
                        devices={devices}
                        kind="videoinput"
                        label={words.settings.camera}
                        listZIndex={Z_INDEX + 1}
                        systemDefault={words.settings.systemDefault}
                        value={prefs.camera}
                        onChange={(id) => saveHuddlePrefs({ camera: id })}
                    />
                </Box>
            </Box>
        </ModalFrame>
    );
};
