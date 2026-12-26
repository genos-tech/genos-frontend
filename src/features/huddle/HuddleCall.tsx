import { useState } from "react";

import { toggleDevice } from "./callController";
import { useCallKeys } from "./callKeys";
import { callState, patchCall, useCallState } from "./callStore";
import { HuddleAllowDialog } from "./HuddleAllowDialog";
import { HuddleBar } from "./HuddleBar";
import { HuddleFullView } from "./HuddleFullView";
import { HuddleMiniWindow } from "./HuddleMiniWindow";
import { HuddlePreview } from "./HuddlePreview";
import { HandAnnouncer } from "./SignalMarks";
import type { Call, DeviceName } from "./types";
import { useMutedSpeech } from "./useMutedSpeech";

/** The check before joining, and the call that runs: the line at the top, the full view, and the
 *  steps to allow a microphone. */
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
    const onToggle = async (device: DeviceName) => {
        const wasBlocked = call.problem?.device === device && call.problem.trouble === "blocked";
        const problem = await toggleDevice(device);
        // Clicked again and still blocked: the message alone did not help.
        if (problem?.trouble === "blocked" && wasBlocked) setAllow(device);
        // Sharing opens the full view, so it is clear that a screen is shared, and how to stop.
        const me = callState().call?.people.find((person) => person.isMe);
        if (device === "screen" && me?.screen) patchCall({ fullView: true });
    };

    useCallKeys((device) => void onToggle(device));
    const mutedSpeech = useMutedSpeech(call);

    return (
        <>
            <HandAnnouncer people={call.people} />
            <HuddleBar
                call={call}
                mutedSpeech={mutedSpeech}
                onAllow={() => setAllow(call.problem?.device ?? "microphone")}
                onToggle={(device) => void onToggle(device)}
            />
            {call.fullView && (
                <HuddleFullView call={call} onToggle={(device) => void onToggle(device)} />
            )}
            {/* A call that moved to another device has nothing to show here. */}
            {call.phase !== "moved" && (
                <HuddleMiniWindow
                    call={call}
                    mutedSpeech={mutedSpeech}
                    onToggle={(device) => void onToggle(device)}
                />
            )}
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
