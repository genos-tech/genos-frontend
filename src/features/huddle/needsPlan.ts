/** Starting a huddle takes the Core plan or higher (MIP-4072): who that stops, and saying so. */
import type { ComponentType } from "react";

import { toast } from "../../components/ui/feedback/toastStore";
import { getMessages } from "../../i18n";
import { setCallState } from "./callStore";
import { canStartHuddles, liveHuddleIn } from "./liveHuddles";

let dialog: ComponentType | null = null;

/** The dialog, once it was needed. */
export const planDialog = (): ComponentType | null => dialog;

/** Nobody is in the chat's huddle, so going in starts one, and my plan starts none. */
export const isStoppedByPlan = (channelId: string): boolean =>
    !canStartHuddles() && !liveHuddleIn(channelId)?.participants.length;

/** Opens the dialog in place of the huddle. */
export const sayPlanNeeded = async (): Promise<void> => {
    try {
        dialog = (await import("./HuddlePlanDialog")).HuddlePlanDialog;
    } catch {
        // The files of this version are gone: the app was updated under an open tab.
        setCallState({ joining: null });
        toast.error(getMessages().chat.huddle.reload, { id: "huddle" });
        return;
    }
    setCallState({ joining: null, needsPlan: true });
};
