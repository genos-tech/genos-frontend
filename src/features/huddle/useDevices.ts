/**
 * The camera, microphone and speaker of this computer, for Settings and the check before joining
 * (MIP-3896). Nothing is sent anywhere: what is opened here stays in the browser.
 */
import { useCallback, useEffect, useState } from "react";

import type { Background } from "./prefs";
import type { CameraTrouble, DeviceTrouble } from "./types";

export type DeviceKind = "audioinput" | "videoinput" | "audiooutput";

/** Whether this browser lets a page pick the speaker (Safari does not). */
export const canChooseSpeaker = (): boolean =>
    typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

/** Entries a browser lists beside the devices: "whatever the computer uses". */
const ALIASES = ["", "default", "communications"];

/** Those of this kind that are a device of their own. */
export const realDevices = (devices: readonly MediaDeviceInfo[], kind: DeviceKind) =>
    devices.filter((device) => device.kind === kind && !ALIASES.includes(device.deviceId));

/**
 * The name of the device that "the computer's default" is, so that a list can say it. Chrome
 * lists an entry of its own for the default microphone and speaker; without one, the default is
 * the first of its kind. Empty while the browser gives no names.
 */
export const defaultDeviceName = (
    devices: readonly MediaDeviceInfo[],
    kind: DeviceKind
): string => {
    const real = realDevices(devices, kind);
    const alias = devices.find((device) => device.kind === kind && device.deviceId === "default");
    if (!alias) return real[0]?.label ?? "";
    const same = alias.groupId && real.find((device) => device.groupId === alias.groupId);
    // "Default - MacBook Microphone", in the browser's own words for the first part.
    return (same && same.label) || alias.label.replace(/^.+? - /, "");
};

/** The devices there are. Their names come only once the browser allowed one of them. */
export const useDevices = () => {
    const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
    const refresh = useCallback(() => {
        void navigator.mediaDevices
            ?.enumerateDevices?.()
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
 * gave it: the devices have names from then on. With a `background`, what is shown is the
 * camera's picture with it, or nothing when it does not start.
 */
export const useStream = (
    kind: "audio" | "video",
    on: boolean,
    deviceId: string,
    noiseRemoval: boolean,
    onOpen?: () => void,
    background: Background = "none"
) => {
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [trouble, setTrouble] = useState<CameraTrouble | null>(null);
    useEffect(() => {
        setStream(null);
        setTrouble(null);
        if (!on) return undefined;
        let isOver = false;
        let opened: MediaStream | null = null;
        let stopEffect: (() => void) | undefined;
        const stop = () => {
            stopEffect?.();
            opened?.getTracks().forEach((track) => track.stop());
        };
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
                onOpen?.();
                if (background === "none") return setStream(given);
                void import("./background")
                    .then(({ backgroundStream }) => backgroundStream(given, background))
                    .then(
                        (shown) => {
                            stopEffect = shown.stop;
                            if (isOver) return stop();
                            setStream(shown.stream);
                        },
                        () => {
                            stop();
                            if (!isOver) setTrouble("background");
                        }
                    );
            },
            (error) => !isOver && setTrouble(troubleOf(error))
        );
        return () => {
            isOver = true;
            stop();
        };
    }, [kind, on, deviceId, noiseRemoval, onOpen, background]);
    return { stream, trouble };
};
