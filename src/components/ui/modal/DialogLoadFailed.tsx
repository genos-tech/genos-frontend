import { useEffect, useRef } from "react";

import { useTranslation } from "../../../i18n";
import { toast } from "../feedback/toastStore";

/** A dialog whose code did not arrive: say so, and close, as a failed fetch of its data does. */
export const DialogLoadFailed = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
    const { t } = useTranslation();
    const message = t.common.feedback.loadFailedBody;
    // Once per opening: callers pass a new `onClose` on every render.
    const said = useRef(false);

    useEffect(() => {
        if (!open) {
            said.current = false;
            return;
        }
        if (said.current) return;
        said.current = true;
        toast.error(message);
        onClose();
    }, [open, onClose, message]);

    return null;
};
