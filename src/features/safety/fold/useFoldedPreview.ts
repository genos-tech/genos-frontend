import { useCallback } from "react";

import { fmt, useTranslation } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { useFoldedPeople } from "./useFoldedPeople";

type Sender = { userId: string; userName: string } | null | undefined;

/** "Message from Viktor Hale", for a place that quotes a chat in passing; null for a message that
 *  is not folded there. As in the chat itself, a direct message is not. */
export const useFoldedPreview = () => {
    const { t } = useTranslation(withSafety);
    const { preview } = t.safety.fold;
    const isFolded = useFoldedPeople();
    return useCallback(
        (chatType: number, sender: Sender, fromBlocked?: boolean): string | null =>
            chatType !== 1 && sender && isFolded(sender.userId, fromBlocked)
                ? fmt(preview, { name: sender.userName })
                : null,
        [isFolded, preview]
    );
};
