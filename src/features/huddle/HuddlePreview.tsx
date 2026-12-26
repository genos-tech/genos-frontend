/** The window before a huddle: my picture, my voice, my devices and the video quality. Nothing is
 *  asked of the server until its button. */
import { ReactNode, useState } from "react";
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";
import MicRoundedIcon from "@mui/icons-material/MicRounded";
import VideocamOffRoundedIcon from "@mui/icons-material/VideocamOffRounded";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";
import { Box, Button, IconButton } from "@mui/joy";

import { Spinner } from "../../components/ui/feedback/Skeleton";
import { toast } from "../../components/ui/feedback/toastStore";
import { ModalFrame } from "../../components/ui/modal/ModalFrame";
import { touchTargetSx } from "../../components/ui/touchTargets";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { focusRing, g, type } from "../../theme/tokens";
import { canBlur } from "./browserKind";
import { enter } from "./callController";
import { setCallState } from "./callStore";
import {
    BackgroundSelect,
    CameraPicture,
    DeviceSelect,
    Field,
    MicLevel,
    VideoQualitySelect,
} from "./deviceParts";
import { HUDDLE_BAR_Z_INDEX } from "./HuddleBar";
import { liveHuddleIn, useLiveHuddle } from "./liveHuddles";
import { saveHuddlePrefs, useHuddlePrefs } from "./prefs";
import { playRing } from "./ringSound";
import type { DeviceTrouble } from "./types";
import { canChooseSpeaker, useDevices, useStream } from "./useDevices";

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
    const picture = useStream(
        "video",
        camera,
        prefs.camera,
        false,
        refresh,
        canBlur() ? prefs.background : "none"
    );
    const close = () => setCallState({ preview: null });
    const isLive = !!useLiveHuddle(channelId)?.participants.length;
    // Came to join a call that runs: if it ends meanwhile, "Join" does not start a new one.
    const [wasLive] = useState(() => !!liveHuddleIn(channelId)?.participants.length);
    const [testing, setTesting] = useState(false);
    const testSpeaker = async () => {
        setTesting(true);
        await playRing("chime", prefs.speaker).catch(() => {});
        setTesting(false);
    };
    const go = () => {
        if (wasLive && !liveHuddleIn(channelId)) {
            toast.neutral(words.over.ended, { id: "huddle" });
            close();
            return;
        }
        void enter(channelId, chatName, { microphone, camera });
    };
    const troubles = [
        microphone && voice.trouble && words.problems.microphone[voice.trouble as DeviceTrouble],
        camera &&
            picture.trouble &&
            (picture.trouble === "background"
                ? words.problems.backgroundFailed
                : words.problems.camera[picture.trouble]),
    ].filter((message) => !!message);
    const testButton = (
        <IconButton
            aria-label={words.settings.testSpeaker}
            color="neutral"
            loading={testing}
            size="sm"
            sx={{ flexShrink: 0, ...touchTargetSx("&") }}
            title={words.settings.testSpeaker}
            variant="outlined"
            onClick={() => void testSpeaker()}
        >
            <VolumeUpRoundedIcon />
        </IconButton>
    );

    /** A round switch on the picture: what I go in with. Red while I go in without it. */
    const pictureSwitch = (label: string, icon: ReactNode, isOn: boolean, onClick: () => void) => (
        <IconButton
            aria-label={label}
            title={label}
            variant="plain"
            sx={{
                "--Icon-color": "currentColor",
                width: 48,
                height: 48,
                borderRadius: g.radius.full,
                boxShadow: g.shadow.md,
                color: isOn ? g.text.primary : g.danger.solidFg,
                background: isOn ? g.surface.raised : g.danger.solid,
                "&:hover": {
                    color: isOn ? g.text.primary : g.danger.solidFg,
                    background: isOn ? g.surface.raised : g.danger.solid,
                    filter: "brightness(0.94)",
                },
                "&:focus-visible": focusRing,
            }}
            onClick={onClick}
        >
            {icon}
        </IconButton>
    );

    return (
        <ModalFrame
            size="md"
            title={isLive ? words.preview.joinTitle : words.preview.startTitle}
            zIndex={Z_INDEX}
            actions={
                <>
                    <Button color="neutral" size="sm" variant="plain" onClick={close}>
                        {words.preview.cancel}
                    </Button>
                    <Button size="sm" onClick={go}>
                        {isLive ? words.preview.join : words.preview.start}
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
                <Box sx={{ position: "relative", flexShrink: 0 }}>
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
                        ) : !camera ? (
                            words.preview.cameraOff
                        ) : (
                            !picture.trouble && <Spinner label={words.settings.camera} />
                        )}
                    </Box>
                    <Box
                        sx={{
                            position: "absolute",
                            insetInline: 0,
                            bottom: 10,
                            display: "flex",
                            justifyContent: "center",
                            gap: 1.5,
                        }}
                    >
                        {pictureSwitch(
                            microphone ? words.controls.mute : words.controls.unmute,
                            microphone ? <MicRoundedIcon /> : <MicOffRoundedIcon />,
                            microphone,
                            () => setMicrophone(!microphone)
                        )}
                        {pictureSwitch(
                            camera ? words.controls.cameraOff : words.controls.cameraOn,
                            camera ? <VideocamRoundedIcon /> : <VideocamOffRoundedIcon />,
                            camera,
                            () => setCamera(!camera)
                        )}
                    </Box>
                </Box>
                <Box aria-live="polite" sx={{ ...type("body-sm"), color: g.danger.text }}>
                    {troubles.map((message) => (
                        <div key={String(message)}>{message}</div>
                    ))}
                </Box>
                {/* The voice first, then the picture; each list under its own name. */}
                <Field label={words.settings.microphone}>
                    <DeviceSelect
                        defaultNamed={words.settings.defaultNamed}
                        devices={devices}
                        kind="audioinput"
                        label={words.settings.microphone}
                        listZIndex={Z_INDEX + 1}
                        systemDefault={words.settings.systemDefault}
                        value={prefs.microphone}
                        onChange={(id) => saveHuddlePrefs({ microphone: id })}
                    />
                    {voice.stream ? (
                        <Box sx={{ flexShrink: 0, mt: 0.75 }}>
                            <MicLevel label={words.settings.micLevel} stream={voice.stream} />
                        </Box>
                    ) : (
                        !microphone && (
                            <Box sx={{ ...type("body-xs"), color: g.text.secondary, mt: 0.5 }}>
                                {words.preview.micOff}
                            </Box>
                        )
                    )}
                </Field>
                <Field label={words.settings.speaker}>
                    {canChooseSpeaker() ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            <DeviceSelect
                                defaultNamed={words.settings.defaultNamed}
                                devices={devices}
                                kind="audiooutput"
                                label={words.settings.speaker}
                                listZIndex={Z_INDEX + 1}
                                systemDefault={words.settings.systemDefault}
                                value={prefs.speaker}
                                onChange={(speaker) => saveHuddlePrefs({ speaker })}
                            />
                            {testButton}
                        </Box>
                    ) : (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                            <Box sx={{ ...type("body-xs"), color: g.text.secondary, flex: 1 }}>
                                {words.settings.speakerByBrowser}
                            </Box>
                            {testButton}
                        </Box>
                    )}
                </Field>
                <Field label={words.settings.camera}>
                    <DeviceSelect
                        defaultNamed={words.settings.defaultNamed}
                        devices={devices}
                        kind="videoinput"
                        label={words.settings.camera}
                        listZIndex={Z_INDEX + 1}
                        systemDefault={words.settings.systemDefault}
                        value={prefs.camera}
                        onChange={(id) => saveHuddlePrefs({ camera: id })}
                    />
                </Field>
                <Box
                    sx={{
                        display: "grid",
                        gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                        gap: 1.5,
                    }}
                >
                    <Field label={words.settings.background}>
                        <BackgroundSelect
                            disabled={!canBlur()}
                            label={words.settings.background}
                            listZIndex={Z_INDEX + 1}
                            names={words.settings.backgrounds}
                            value={canBlur() ? prefs.background : "none"}
                            onChange={(background) => saveHuddlePrefs({ background })}
                        />
                    </Field>
                    <Field label={words.settings.videoQuality}>
                        <VideoQualitySelect
                            label={words.settings.videoQuality}
                            listZIndex={Z_INDEX + 1}
                            names={words.settings.qualities}
                            value={prefs.videoQuality}
                            onChange={(videoQuality) => saveHuddlePrefs({ videoQuality })}
                        />
                    </Field>
                </Box>
                {!canBlur() && (
                    <Box sx={{ ...type("body-xs"), color: g.text.secondary }}>
                        {words.settings.backgroundCannot}
                    </Box>
                )}
            </Box>
        </ModalFrame>
    );
};
