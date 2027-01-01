/**
 * Opening a huddle, from the app's side (MIP-3532): fetches the call and its screens on the first
 * click, so a person who never opens one never downloads LiveKit.
 */
import type { ComponentType } from "react";

import { toast } from "../../components/ui/feedback/toastStore";
import { getMessages } from "../../i18n";
import { callState, patchCall, setCallState } from "./callStore";
import { refreshLiveHuddles } from "./liveHuddles";
import { isStoppedByPlan, sayPlanNeeded } from "./needsPlan";

type Controller = typeof import("./callController");

let controller: Controller | null = null;
let screens: ComponentType | null = null;

/** The call's windows, once a call has fetched them. A call never runs without them. */
export const callScreens = (): ComponentType | null => screens;

const load = async (): Promise<Controller> => {
    const [loaded, view] = await Promise.all([import("./callController"), import("./HuddleCall")]);
    controller = loaded;
    screens = view.HuddleCall;
    return loaded;
};

/** Starts the chat's huddle or joins the one that runs. In it already: opens the call window. */
export const joinHuddle = async (channelId: string, chatName: string): Promise<void> => {
    const { call, joining } = callState();
    if (joining === channelId) return;
    if (call?.channelId === channelId && call.phase !== "moved") {
        patchCall({ window: "call" });
        return;
    }
    setCallState({ joining: channelId, full: null });
    if (isStoppedByPlan(channelId)) {
        // My plan, or who is in the huddle, may have changed since the list was read.
        await refreshLiveHuddles();
        if (callState().joining !== channelId) return;
        if (isStoppedByPlan(channelId)) return sayPlanNeeded();
    }
    let ready: Controller;
    try {
        ready = await load();
    } catch {
        // The files of this version are gone: the app was updated under an open tab.
        setCallState({ joining: null });
        toast.error(getMessages().chat.huddle.reload, { id: "huddle" });
        return;
    }
    // Clicked another chat's headset meanwhile: that one wins.
    if (callState().joining === channelId) await ready.join(channelId, chatName);
};

/** Ends the call here, if one runs. */
export const leaveHuddle = (): void => {
    if (callState().preview) setCallState({ preview: null });
    if (callState().call || callState().joining) controller?.leave();
    if (callState().joining) setCallState({ joining: null });
};
