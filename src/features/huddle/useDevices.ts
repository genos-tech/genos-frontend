/**
 * The camera, microphone and speaker of this computer, for Settings and the check before joining
 * (MIP-3896). Nothing is sent anywhere: what is opened here stays in the browser.
 */
import { useCallback, useEffect, useState } from "react";

import type { DeviceTrouble } from "./types";

export type DeviceKind = "audioinput" | "videoinput" | "audiooutput";

/** Whether this browser lets a page pick the speaker (Safari does not). */
export const canChooseSpeaker = (): boolean =>
    typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

/** The devices there are. Their names come only once the browser allowed one of them. */
export const useDevices = () => {
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const refresh = useCallback(() => {
        void navigator.mediaDevices
            ?.enumerateDevices()
            .then(setDevices)
            .catch(() => {});
    }, []);
    useEffect(() => {
        refresh();
        const media = navigator.mediaDevices;
        media?.addEventListener?.("devicechange", refresh);
        return () => media?.removeEventListener?.("devicechange", refresh);
    }, [refresh]);
    return { devices, refresh };
};

const troubleOf = (error: unknown): DeviceTrouble => {
    const name = (error as { name?: string })?.name;
    if (name === "NotAllowedError" || name === "SecurityError") return "blocked";
    if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
    return name === "NotReadableError" ? "busy" : "other";
};

/**
 * The microphone or the camera while `on`, let go when it is not. `onOpen` runs when the browser
 * gave it: the devices have names from then on.
 */
export const useStream = (
    kind: "audio" | "video",
    on: boolean,
    deviceId: string,
    noiseRemoval: boolean,
    onOpen?: () => void
) => {
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [trouble, setTrouble] = useState<DeviceTrouble | null>(null);
    useEffect(() => {
        setStream(null);
        setTrouble(null);
        if (!on) return undefined;
        let isOver = false;
        let opened: MediaStream | null = null;
        const stop = () => opened?.getTracks().forEach((track) => track.stop());
        const chosen = deviceId ? { deviceId } : {};
        const wanted =
            kind === "video"
                ? { video: deviceId ? chosen : true }
                : { audio: { ...chosen, noiseSuppression: noiseRemoval, echoCancellation: true } };
        const media = navigator.mediaDevices;
        if (!media?.getUserMedia) {
            setTrouble("other");
            return undefined;
        }
        media.getUserMedia(wanted).then(
            (given) => {
                opened = given;
                // Given after it was no longer wanted: let go at once.
                if (isOver) return stop();
                setStream(given);
                onOpen?.();
            },
            (error) => !isOver && setTrouble(troubleOf(error))
        );
        return () => {
            isOver = true;
            stop();
        };
    }, [kind, on, deviceId, noiseRemoval, onOpen]);
    return { stream, trouble };
};
