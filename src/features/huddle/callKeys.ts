/**
 * The keys of a running call (MIP-3963): hold Space to talk while muted and the call window or
 * the mini window is shown, Alt+Shift+M for the microphone and Alt+Shift+V for the camera.
 */
import { useEffect, useRef } from "react";

import { startTalking, stopTalking } from "./callController";
import { callState } from "./callStore";
import type { DeviceName } from "./types";

const isMac = () => /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? "");

export const MIC_SHORTCUT = "Alt+Shift+M";
export const CAMERA_SHORTCUT = "Alt+Shift+V";

/** As a tooltip shows it. */
export const shortcutLabel = (shortcut: string): string =>
    isMac() ? shortcut.replace("Alt+", "⌥").replace("Shift+", "⇧") : shortcut;

/** A touch screen has no Space to hold. */
export const isTouchScreen = (): boolean =>
    globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;

/** Where Space types, presses or picks something. */
const USES_SPACE = [
    "input",
    "textarea",
    "select",
    "button",
    "a[href]",
    "summary",
    "video[controls]",
    "audio[controls]",
    "[contenteditable]:not([contenteditable='false'])",
    "[role='button']",
    "[role='link']",
    "[role='textbox']",
    "[role='combobox']",
    "[role='checkbox']",
    "[role='radio']",
    "[role='switch']",
    "[role='slider']",
    "[role='tab']",
    "[role='menu']",
    "[role='menuitem']",
    "[role='menuitemradio']",
    "[role='menuitemcheckbox']",
    "[role='listbox']",
    "[role='option']",
    "[role='grid']",
    "[role='tree']",
].join(",");

export const usesSpace = (target: EventTarget | null): boolean => {
    // Asked of the element itself: one in the mini window is no `Element` of this window.
    const element = target as Element | null;
    return typeof element?.closest === "function" && element.closest(USES_SPACE) !== null;
};

const toggle = (device: "microphone" | "camera", onToggle: (device: DeviceName) => void) => {
    const { call } = callState();
    const me = call?.people.find((person) => person.isMe);
    if (!call || !me) return;
    const isOn = device === "microphone" ? me.micOn : Boolean(me.camera);
    // As the buttons: nothing is switched on before the others can hear me.
    if (call.phase === "connected" || (call.phase === "reconnecting" && isOn)) onToggle(device);
};

/** `host`: the window whose keys are heard; null while there is none, as for a closed mini window. */
export const useCallKeys = (
    onToggle: (device: DeviceName) => void,
    host: Window | null = window,
    /** Off while the call is only the line at the top: there Space is the page's. */
    canTalk = true
): void => {
    const latest = useRef(onToggle);
    latest.current = onToggle;
    useEffect(() => {
        if (!host) return undefined;
        let held = false;
        const release = () => {
            if (!held) return;
            held = false;
            stopTalking();
        };
        const onDown = (event: KeyboardEvent) => {
            if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey) {
                const device =
                    event.code === "KeyM" ? "microphone" : event.code === "KeyV" ? "camera" : null;
                if (!device) return;
                event.preventDefault();
                if (!event.repeat) toggle(device, latest.current);
                return;
            }
            if (event.code !== "Space" || !canTalk) return;
            // Held on: the page must not scroll under it.
            if (held) return event.preventDefault();
            if (event.repeat || event.defaultPrevented || usesSpace(event.target)) return;
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            held = startTalking();
            if (held) event.preventDefault();
        };
        const onUp = (event: KeyboardEvent) => {
            if (event.code !== "Space" || !held) return;
            event.preventDefault();
            release();
        };
        host.addEventListener("keydown", onDown);
        host.addEventListener("keyup", onUp, true);
        // The key may come up where this window does not hear it.
        host.addEventListener("blur", release);
        // Kept: a window that was closed no longer says which document it had.
        const shown = host.document;
        shown.addEventListener("visibilitychange", release);
        return () => {
            host.removeEventListener("keydown", onDown);
            host.removeEventListener("keyup", onUp, true);
            host.removeEventListener("blur", release);
            shown.removeEventListener("visibilitychange", release);
            release();
        };
    }, [host, canTalk]);
};
