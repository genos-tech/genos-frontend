/**
 * What a call has to tell the person in it, and what they can do about it. The call window, the
 * line at the top and the mini window all say the same.
 */
import { fmt, useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { ALONE_ENDS_MS, leave, rejoin, startSound, stayAlone } from "./callController";
import { isTouchScreen } from "./callKeys";
import { patchCall } from "./callStore";
import type { Call, DeviceName } from "./types";

const ALONE_SAID_AFTER_MS = 60_000;
const REJOIN_AFTER_MS = 30_000;

export type CallMessage = {
    /** The one the call window also says in its middle. */
    kind?: "ringing";
    text: string;
    warn?: boolean;
    action?: { label: string; onClick: () => void };
    onClose?: () => void;
};

export type CallActions = {
    /** Opens the steps to allow a microphone or camera. */
    onAllow: () => void;
    onToggle: (device: DeviceName) => void;
    /** I am speaking with the microphone off. */
    mutedSpeech?: boolean;
    /** Said on the line at the top, where Space is not held to talk. */
    noTalkKey?: boolean;
};

/** "Ringing Ann…", then "Ann didn't answer yet": I started a direct-message huddle (MIP-3895). */
export const useRingingText = (call: Call, now: number): string => {
    const { messages } = useTranslation(withHuddle).t.huddle;
    const text = now < (call.ringingUntil ?? 0) ? messages.ringing : messages.noAnswer;
    return fmt(text, { name: call.chatName });
};

export const useCallMessage = (
    call: Call,
    now: number,
    { onAllow, onToggle, mutedSpeech, noTalkKey }: CallActions
): CallMessage | null => {
    const { messages, problems, live, controls } = useTranslation(withHuddle).t.huddle;
    const ringing = useRingingText(call, now);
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
            text:
                call.problem.trouble === "background"
                    ? problems.backgroundFailed
                    : problems[device][call.problem.trouble],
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
            text: noTalkKey || isTouchScreen() ? live.muted : live.mutedHold,
            warn: true,
            action: { label: controls.unmute, onClick: () => onToggle("microphone") },
        };
    }
    const isAlone = call.aloneSince !== null && now - call.aloneSince < ALONE_SAID_AFTER_MS;
    if (call.ringingUntil && isAlone) return { kind: "ringing", text: ringing };
    if (call.aloneSince !== null && now - call.aloneSince >= ALONE_SAID_AFTER_MS) {
        const left = call.aloneSince + ALONE_ENDS_MS - now;
        return {
            text: fmt(messages.alone, { minutes: Math.max(1, Math.ceil(left / 60_000)) }),
            action: { label: messages.stay, onClick: () => void stayAlone() },
        };
    }
    return null;
};
