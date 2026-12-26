import { useEffect, useState } from "react";

import { toggleDevice } from "./callController";
import { useCallKeys } from "./callKeys";
import { callState, patchCall, useCallState } from "./callStore";
import { HuddleAllowDialog } from "./HuddleAllowDialog";
import { HuddleBar } from "./HuddleBar";
import { HuddleFullView } from "./HuddleFullView";
import { HuddleMiniWindow } from "./HuddleMiniWindow";
import { HuddlePreview } from "./HuddlePreview";
import { useDialogOpen } from "./lineBesideDialogs";
import { closeMiniWindow } from "./miniWindow";
import { HandAnnouncer } from "./SignalMarks";
import type { Call, DeviceName } from "./types";
import { useMutedSpeech } from "./useMutedSpeech";

/** The check before joining, and the call that runs: its one window, and the steps to allow a
 *  microphone. */
export const HuddleCall = () => {
    const preview = useCallState((s) => s.preview);
    return (
        <>
            {/* One per chat: what was chosen for one is not carried to the next. */}
            {preview && <HuddlePreview key={preview.channelId} {...preview} />}
            <RunningCall />
        </>
    );
};

const RunningCall = () => {
    const call = useCallState((s) => s.call);
    return call && <Screens call={call} />;
};

const Screens = ({ call }: { call: Call }) => {
    // The device the steps are about; null while they are closed.
    const [allow, setAllow] = useState<DeviceName | null>(null);
    // The app's screens go: so does the window drawn from them.
    useEffect(() => closeMiniWindow, []);
    return call && <Screens call={call} />;
};

const Screens = ({ call }: { call: Call }) => {
    // The device the steps are about; null while they are closed.
    const [allow, setAllow] = useState<DeviceName | null>(null);
    const dialogOpen = useDialogOpen();

    const onToggle = async (device: DeviceName) => {
        const wasBlocked = call.problem?.device === device && call.problem.trouble === "blocked";
        const problem = await toggleDevice(device);
        // Clicked again and still blocked: the message alone did not help.
        if (problem?.trouble === "blocked" && wasBlocked) openAllow(device);
        // Sharing opens the call window, so it is clear that a screen is shared, and how to stop.
        const me = callState().call?.people.find((person) => person.isMe);
        if (device === "screen" && me?.screen && callState().call?.window === "bar") {
            patchCall({ window: "call" });
        }
    };

    /** The steps are a dialog of the page: from the mini window, the call window comes first. */
    const openAllow = (device: DeviceName) => {
        if (callState().call?.window === "mini") {
            patchCall({ window: "call" });
            window.focus();
        }
        setAllow(device);
    };

    useCallKeys((device) => void onToggle(device));
    const mutedSpeech = useMutedSpeech(call);

    const actions = {
        mutedSpeech,
        onAllow: () => openAllow(call.problem?.device ?? "microphone"),
        onToggle: (device: DeviceName) => void onToggle(device),
    };
    // A dialog covers the call window: meanwhile the line, which is over dialogs, is what shows.
    const overDialog = call.window === "call" && dialogOpen;

    return (
        <>
            <HandAnnouncer people={call.people} />
            {(call.window === "bar" || overDialog) && (
                <HuddleBar call={call} overDialog={overDialog} {...actions} />
            )}
            {call.window === "call" && (
                <HuddleFullView call={call} covered={overDialog} {...actions} />
            )}
            {call.window === "mini" && <HuddleMiniWindow call={call} {...actions} />}
            <HuddleAllowDialog
                open={allow !== null}
                onClose={() => setAllow(null)}
                onDone={() => {
                    const device = allow ?? "microphone";
                    setAllow(null);
                    void onToggle(device);
                }}
            />
        </>
    );
};
