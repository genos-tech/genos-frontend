/**
 * How this computer joins a huddle (MIP-3896): kept in this browser, because the microphone,
 * camera and speaker are this computer's. The switches for ringing and notices are the account's
 * notification settings, not these.
 */
import { useSyncExternalStore } from "react";

export const RING_SOUNDS = ["chime", "bell", "pulse"] as const;
export type RingSound = (typeof RING_SOUNDS)[number];

/** The size of the picture my camera sends: 360p, 720p and 1080p. */
export const VIDEO_QUALITIES = ["low", "standard", "high"] as const;
export type VideoQuality = (typeof VIDEO_QUALITIES)[number];

export type HuddlePrefs = {
    joinMicrophone: boolean;
    joinCamera: boolean;
    /** Show the window with camera and microphone before joining; starting always shows it. */
    checkOnJoin: boolean;
    videoQuality: VideoQuality;
    noiseRemoval: boolean;
    /** Blur what is behind me in the camera's picture. */
    blur: boolean;
    ringSound: RingSound;
    /** Device ids; empty: the computer's default. */
    microphone: string;
    camera: string;
    speaker: string;
};

export const DEFAULT_PREFS: HuddlePrefs = {
    joinMicrophone: true,
    joinCamera: false,
    checkOnJoin: true,
    videoQuality: "standard",
    noiseRemoval: true,
    blur: false,
    ringSound: "chime",
    microphone: "",
    camera: "",
    speaker: "",
};

const KEY = "genos-huddle-settings";

/** Only what has the right type is taken: the rest is the default. */
const parse = (text: string | null): HuddlePrefs => {
    const prefs: Record<string, unknown> = { ...DEFAULT_PREFS };
    try {
        const kept = JSON.parse(text ?? "{}") as Record<string, unknown>;
        for (const [name, value] of Object.entries(DEFAULT_PREFS)) {
            if (typeof kept[name] === typeof value) prefs[name] = kept[name];
        }
    } catch {
        // Not ours to read: the defaults.
    }
    if (!RING_SOUNDS.includes(prefs.ringSound as RingSound)) prefs.ringSound = "chime";
    if (!VIDEO_QUALITIES.includes(prefs.videoQuality as VideoQuality)) {
        prefs.videoQuality = "standard";
    }
    return prefs as HuddlePrefs;
};

const read = (): string | null => {
    try {
        return localStorage.getItem(KEY);
    } catch {
        return null;
    }
};

const listeners = new Set<() => void>();
let text: string | null = null;
let prefs = DEFAULT_PREFS;

/** The same object until what is stored changes, also when another tab changes it. */
export const huddlePrefs = (): HuddlePrefs => {
    const now = read();
    if (now !== text) {
        text = now;
        prefs = parse(now);
    }
    return prefs;
};

export const saveHuddlePrefs = (patch: Partial<HuddlePrefs>): void => {
    try {
        localStorage.setItem(KEY, JSON.stringify({ ...huddlePrefs(), ...patch }));
    } catch {
        // No room or no storage: the choice lasts until the page is left.
        prefs = { ...huddlePrefs(), ...patch };
    }
    for (const listener of listeners) listener();
};

export const subscribeHuddlePrefs = (listener: () => void): (() => void) => {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", listener);
    };
};

export const useHuddlePrefs = (): HuddlePrefs =>
    useSyncExternalStore(subscribeHuddlePrefs, huddlePrefs);
