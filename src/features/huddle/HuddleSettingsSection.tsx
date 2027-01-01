/** Settings → Huddles (MIP-3896). */
import { ReactNode, useState } from "react";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import { Box, Button, Chip, Option, Select, Sheet, Stack, Switch, Typography } from "@mui/joy";

import { SettingRow } from "../../components/ui/settings/SettingRow";
import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import type { SettingGuideId } from "../../manual/settingsMap";
import { useNotificationsContext } from "../../services/notifications/notificationsContextState";
import { g } from "../../theme/tokens";
import { PICTURE_URLS } from "./backgrounds";
import { canBlur } from "./browserKind";
import {
    BackgroundSelect,
    CameraPicture,
    DeviceSelect,
    MicLevel,
    VideoQualitySelect,
} from "./deviceParts";
import { RING_SOUNDS, saveHuddlePrefs, useHuddlePrefs, type RingSound } from "./prefs";
import { playRing } from "./ringSound";
import type { DeviceTrouble } from "./types";
import { canChooseSpeaker, useDevices, useStream } from "./useDevices";

const Card = ({
    icon,
    title,
    help,
    children,
}: {
    icon: ReactNode;
    title: string;
    help?: string;
    children: ReactNode;
}) => (
    <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
        <Stack alignItems="center" direction="row" spacing={1} sx={{ mb: help ? 0.5 : 1.5 }}>
            {icon}
            <Typography level="title-md">{title}</Typography>
        </Stack>
        {help && (
            <Typography level="body-xs" sx={{ mb: 1.5 }}>
                {help}
            </Typography>
        )}
        <Stack spacing={1.5} useFlexGap>
            {children}
        </Stack>
    </Sheet>
);

const Text = ({ title, help }: { title: string; help?: string }) => (
    <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography level="title-sm">{title}</Typography>
        {help && <Typography level="body-xs">{help}</Typography>}
    </Box>
);

const SwitchRow = ({
    guideId,
    title,
    help,
    checked,
    disabled,
    onChange,
}: {
    guideId: SettingGuideId;
    title: string;
    help?: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
}) => (
    <SettingRow
        alignItems="center"
        direction="row"
        disabled={disabled}
        guideId={guideId}
        justifyContent="space-between"
        spacing={2}
    >
        <Text help={help} title={title} />
        <Switch
            checked={checked}
            disabled={disabled}
            slotProps={{ input: { "aria-label": title } }}
            onChange={(event) => onChange(event.target.checked)}
        />
    </SettingRow>
);

/** A device, its select, and the button that tries it. */
const DeviceRow = ({
    guideId,
    title,
    select,
    action,
    children,
}: {
    guideId: SettingGuideId;
    title: string;
    select: ReactNode;
    action?: ReactNode;
    children?: ReactNode;
}) => (
    <SettingRow direction="column" guideId={guideId} spacing={0.75}>
        <Typography level="title-sm">{title}</Typography>
        <Stack
            alignItems={{ xs: "stretch", sm: "center" }}
            direction={{ xs: "column", sm: "row" }}
            spacing={1}
            useFlexGap
        >
            <Box sx={{ flex: 1, minWidth: 0 }}>{select}</Box>
            {action}
        </Stack>
        {children}
    </SettingRow>
);

export const HuddleSettingsSection = () => {
    const words = useTranslation(withHuddle).t.huddle;
    const text = words.settings;
    const prefs = useHuddlePrefs();
    const notifications = useNotificationsContext();
    const { devices, refresh } = useDevices();
    const [testMicrophone, setTestMicrophone] = useState(false);
    const [testCamera, setTestCamera] = useState(false);
    const [playing, setPlaying] = useState<"ring" | "speaker" | null>(null);
    const voice = useStream(
        "audio",
        testMicrophone,
        prefs.microphone,
        prefs.noiseRemoval,
        refresh
    );
    const background = canBlur() ? prefs.background : "none";
    const picture = useStream("video", testCamera, prefs.camera, false, refresh, background);

    const play = async (what: "ring" | "speaker", sound: RingSound, speaker = "") => {
        setPlaying(what);
        await playRing(sound, speaker).catch(() => {});
        setPlaying(null);
    };

    const preferences = notifications?.preferences;
    const isOff = !preferences?.masterEnabled || !preferences.enableChats;
    const isOn = (key: "huddle_ring" | "huddle_start") =>
        !isOff && (preferences?.categorySettings[key] ?? true);

    const tryButton = (label: string, onClick: () => void, busy = false) => (
        <Button
            color="neutral"
            disabled={busy}
            size="sm"
            sx={{ flexShrink: 0 }}
            variant="outlined"
            onClick={onClick}
        >
            {label}
        </Button>
    );
    const trouble = (message: string | false) =>
        message && (
            <Typography level="body-xs" role="alert" sx={{ color: g.danger.text }}>
                {message}
            </Typography>
        );

    return (
        <>
            <Card icon={<HeadsetMicRoundedIcon />} title={text.joining}>
                <SwitchRow
                    checked={prefs.joinMicrophone}
                    guideId="huddles.joinMicrophone"
                    title={text.joinMicrophone}
                    onChange={(joinMicrophone) => saveHuddlePrefs({ joinMicrophone })}
                />
                <SwitchRow
                    checked={prefs.joinCamera}
                    guideId="huddles.joinCamera"
                    title={text.joinCamera}
                    onChange={(joinCamera) => saveHuddlePrefs({ joinCamera })}
                />
                <SwitchRow
                    checked={prefs.checkOnJoin}
                    guideId="huddles.preview"
                    help={text.previewHelp}
                    title={text.preview}
                    onChange={(checkOnJoin) => saveHuddlePrefs({ checkOnJoin })}
                />
                <SwitchRow
                    checked={prefs.noiseRemoval}
                    guideId="huddles.noiseRemoval"
                    title={text.noiseRemoval}
                    onChange={(noiseRemoval) => saveHuddlePrefs({ noiseRemoval })}
                />
            </Card>

            <Card help={text.devicesHelp} icon={<TuneRoundedIcon />} title={text.devices}>
                <DeviceRow
                    guideId="huddles.microphone"
                    title={text.microphone}
                    action={tryButton(testMicrophone ? text.stopTest : text.testMicrophone, () =>
                        setTestMicrophone(!testMicrophone)
                    )}
                    select={
                        <DeviceSelect
                            defaultNamed={text.defaultNamed}
                            devices={devices}
                            kind="audioinput"
                            label={text.microphone}
                            systemDefault={text.systemDefault}
                            value={prefs.microphone}
                            onChange={(microphone) => saveHuddlePrefs({ microphone })}
                        />
                    }
                >
                    {voice.stream && <MicLevel label={text.micLevel} stream={voice.stream} />}
                    {trouble(
                        !!voice.trouble &&
                            words.problems.microphone[voice.trouble as DeviceTrouble]
                    )}
                </DeviceRow>
                <DeviceRow
                    guideId="huddles.camera"
                    title={text.camera}
                    action={tryButton(testCamera ? text.stopTest : text.testCamera, () =>
                        setTestCamera(!testCamera)
                    )}
                    select={
                        <DeviceSelect
                            defaultNamed={text.defaultNamed}
                            devices={devices}
                            kind="videoinput"
                            label={text.camera}
                            systemDefault={text.systemDefault}
                            value={prefs.camera}
                            onChange={(camera) => saveHuddlePrefs({ camera })}
                        />
                    }
                >
                    {picture.stream && (
                        <Box
                            sx={{
                                width: "100%",
                                maxWidth: 320,
                                aspectRatio: "16 / 9",
                                borderRadius: g.radius.lg,
                                overflow: "hidden",
                                background: g.hover,
                            }}
                        >
                            <CameraPicture label={text.camera} stream={picture.stream} />
                        </Box>
                    )}
                    {trouble(
                        !!picture.trouble &&
                            (picture.trouble === "background"
                                ? words.problems.backgroundFailed
                                : words.problems.camera[picture.trouble])
                    )}
                </DeviceRow>
                <DeviceRow
                    guideId="huddles.background"
                    title={text.background}
                    select={
                        <BackgroundSelect
                            disabled={!canBlur()}
                            label={text.background}
                            names={text.backgrounds}
                            value={background}
                            onChange={(background) => saveHuddlePrefs({ background })}
                        />
                    }
                >
                    <Typography level="body-xs">
                        {canBlur() ? text.backgroundHelp : text.backgroundCannot}
                    </Typography>
                    {/* The chosen picture, while the camera test does not show it. */}
                    {background !== "none" && background !== "blur" && !testCamera && (
                        <Box
                            alt={text.backgrounds[background]}
                            component="img"
                            src={PICTURE_URLS[background]}
                            sx={{
                                width: "100%",
                                maxWidth: 160,
                                aspectRatio: "16 / 9",
                                borderRadius: g.radius.sm,
                            }}
                        />
                    )}
                </DeviceRow>
                <DeviceRow
                    guideId="huddles.videoQuality"
                    title={text.videoQuality}
                    select={
                        <VideoQualitySelect
                            label={text.videoQuality}
                            names={text.qualities}
                            value={prefs.videoQuality}
                            onChange={(videoQuality) => saveHuddlePrefs({ videoQuality })}
                        />
                    }
                >
                    <Typography level="body-xs">{text.videoQualityHelp}</Typography>
                </DeviceRow>
                <DeviceRow
                    guideId="huddles.speaker"
                    title={text.speaker}
                    action={tryButton(
                        playing === "speaker" ? text.playing : text.testSpeaker,
                        () => void play("speaker", "chime", prefs.speaker),
                        playing !== null
                    )}
                    select={
                        canChooseSpeaker() ? (
                            <DeviceSelect
                                defaultNamed={text.defaultNamed}
                                devices={devices}
                                kind="audiooutput"
                                label={text.speaker}
                                systemDefault={text.systemDefault}
                                value={prefs.speaker}
                                onChange={(speaker) => saveHuddlePrefs({ speaker })}
                            />
                        ) : (
                            <Typography level="body-xs">{text.speakerByBrowser}</Typography>
                        )
                    }
                >
                    <Typography level="body-xs">{text.speakerHelp}</Typography>
                </DeviceRow>
            </Card>

            <Card
                help={isOff ? text.notificationsOff : undefined}
                icon={<NotificationsActiveRoundedIcon />}
                title={text.ringing}
            >
                <SwitchRow
                    checked={isOn("huddle_ring")}
                    disabled={isOff}
                    guideId="huddles.ring"
                    help={text.ringHelp}
                    title={text.ring}
                    onChange={(on) => notifications?.setSubCategoryEnabled("huddle_ring", on)}
                />
                <DeviceRow
                    guideId="huddles.ringSound"
                    title={text.ringSound}
                    action={tryButton(
                        playing === "ring" ? text.playing : text.listen,
                        () => void play("ring", prefs.ringSound),
                        playing !== null
                    )}
                    select={
                        <Select
                            size="sm"
                            slotProps={{ button: { "aria-label": text.ringSound } }}
                            value={prefs.ringSound}
                            onChange={(_, ringSound) => {
                                if (!ringSound) return;
                                saveHuddlePrefs({ ringSound });
                                // Heard as it is chosen.
                                void play("ring", ringSound);
                            }}
                        >
                            {RING_SOUNDS.map((sound) => (
                                <Option key={sound} value={sound}>
                                    {text.sounds[sound]}
                                </Option>
                            ))}
                        </Select>
                    }
                />
                <SwitchRow
                    checked={isOn("huddle_start")}
                    disabled={isOff}
                    guideId="huddles.groupNotice"
                    title={text.groupNotice}
                    onChange={(on) => notifications?.setSubCategoryEnabled("huddle_start", on)}
                />
            </Card>

            {/* Not built (Ken, 2026-12-25): named as what is coming, with nothing to press. */}
            <Sheet sx={{ p: 2, borderRadius: "lg" }} variant="outlined">
                <Stack
                    alignItems="center"
                    direction="row"
                    justifyContent="space-between"
                    spacing={2}
                >
                    <Text help={text.captionsHelp} title={text.captions} />
                    <Chip size="sm" variant="soft">
                        {text.coming}
                    </Chip>
                </Stack>
            </Sheet>
        </>
    );
};
