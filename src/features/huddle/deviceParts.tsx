/** How those devices show: my picture, my voice as a bar, and the list to choose one from. */
import { useEffect, useRef } from "react";
import { Box, Option, Select } from "@mui/joy";

import { g, type } from "../../theme/tokens";
import { VIDEO_QUALITIES, type VideoQuality } from "./prefs";
import type { DeviceKind } from "./useDevices";

/** My own picture, as a mirror shows it. */
export const CameraPicture = ({ stream, label }: { stream: MediaStream; label: string }) => {
    const video = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        if (video.current) video.current.srcObject = stream;
    }, [stream]);
    return (
        <Box
            ref={video}
            aria-label={label}
            component="video"
            sx={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
                transform: "scaleX(-1)",
            }}
            autoPlay
            muted
            playsInline
        />
    );
};

/** A bar that moves with the voice. */
export const MicLevel = ({ stream, label }: { stream: MediaStream; label: string }) => {
    const bar = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (typeof AudioContext === "undefined") return undefined;
        const context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        context.createMediaStreamSource(stream).connect(analyser);
        void context.resume?.().catch(() => {});
        const wave = new Uint8Array(analyser.fftSize);
        let frame = 0;
        const draw = () => {
            analyser.getByteTimeDomainData(wave);
            let sum = 0;
            for (const sample of wave) sum += ((sample - 128) / 128) ** 2;
            // Speech sits low on the scale: stretched, so it is seen.
            const level = Math.min(1, Math.sqrt(sum / wave.length) * 5);
            if (bar.current) bar.current.style.transform = `scaleX(${level})`;
            frame = requestAnimationFrame(draw);
        };
        draw();
        return () => {
            cancelAnimationFrame(frame);
            void context.close().catch(() => {});
        };
    }, [stream]);
    return (
        <Box
            aria-label={label}
            role="img"
            sx={{
                height: 8,
                width: "100%",
                borderRadius: g.radius.sm,
                background: g.hover,
                overflow: "hidden",
            }}
        >
            <Box
                ref={bar}
                sx={{
                    height: "100%",
                    background: g.success.solid,
                    transformOrigin: "left",
                    transform: "scaleX(0)",
                    '[dir="rtl"] &': { transformOrigin: "right" },
                }}
            />
        </Box>
    );
};

type SelectProps = {
    kind: DeviceKind;
    /** What the select is called, and a device the browser gives no name. */
    label: string;
    systemDefault: string;
    value: string;
    devices: readonly MediaDeviceInfo[];
    onChange: (deviceId: string) => void;
    /** Over the dialog the select is in. */
    listZIndex?: number;
};

/** One device of a kind. A chosen one that is not plugged in shows as the default, and is kept. */
export const DeviceSelect = ({
    kind,
    label,
    systemDefault,
    value,
    devices,
    onChange,
    listZIndex,
}: SelectProps) => {
    // The browser's own "default" entries say what ours says.
    const ofKind = devices.filter(
        (device) =>
            device.kind === kind && !["", "default", "communications"].includes(device.deviceId)
    );
    const isThere = ofKind.some((device) => device.deviceId === value);
    return (
        <Select
            size="sm"
            sx={{ ...type("body-sm"), minWidth: 0, width: "100%" }}
            value={isThere ? value : ""}
            slotProps={{
                button: { "aria-label": label },
                ...(listZIndex !== undefined && { listbox: { sx: { zIndex: listZIndex } } }),
            }}
            onChange={(_, chosen) => chosen !== null && onChange(chosen)}
        >
            <Option value="">{systemDefault}</Option>
            {ofKind.map((device, index) => (
                <Option key={device.deviceId} value={device.deviceId}>
                    {device.label || `${label} ${index + 1}`}
                </Option>
            ))}
        </Select>
    );
};

type QualityProps = {
    label: string;
    names: Record<VideoQuality, string>;
    value: VideoQuality;
    onChange: (quality: VideoQuality) => void;
    listZIndex?: number;
};

export const VideoQualitySelect = ({
    label,
    names,
    value,
    onChange,
    listZIndex,
}: QualityProps) => (
    <Select
        size="sm"
        sx={{ ...type("body-sm"), minWidth: 0, width: "100%" }}
        value={value}
        slotProps={{
            button: { "aria-label": label },
            ...(listZIndex !== undefined && { listbox: { sx: { zIndex: listZIndex } } }),
        }}
        onChange={(_, chosen) => chosen && onChange(chosen)}
    >
        {VIDEO_QUALITIES.map((quality) => (
            <Option key={quality} value={quality}>
                {names[quality]}
            </Option>
        ))}
    </Select>
);

type BackgroundProps = {
    label: string;
    names: { none: string; blur: string };
    blur: boolean;
    onChange: (blur: boolean) => void;
    listZIndex?: number;
};

/** What shows behind me. */
export const BackgroundSelect = ({
    label,
    names,
    blur,
    onChange,
    listZIndex,
}: BackgroundProps) => (
    <Select
        size="sm"
        sx={{ ...type("body-sm"), minWidth: 0, width: "100%" }}
        value={blur ? "blur" : "none"}
        slotProps={{
            button: { "aria-label": label },
            ...(listZIndex !== undefined && { listbox: { sx: { zIndex: listZIndex } } }),
        }}
        onChange={(_, chosen) => chosen && onChange(chosen === "blur")}
    >
        <Option value="none">{names.none}</Option>
        <Option value="blur">{names.blur}</Option>
    </Select>
);
