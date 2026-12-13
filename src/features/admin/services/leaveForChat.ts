// "Message" on a member profile goes to Chats from wherever the person is (MIP-3203). Dialogs are
// mounted outside the screens, so a route change leaves them on top of the chat: each one that can
// be under a member profile listens here and closes itself.

import { useEffect, useRef } from "react";

const EVENT_NAME = "genos:leave-for-chat";

/** Call AFTER the navigation: closing a dialog first would undo it with a history step back. */
export const announceLeftForChat = (): void => {
    window.dispatchEvent(new Event(EVENT_NAME));
};

export const useCloseOnLeaveForChat = (open: boolean, onClose: () => void): void => {
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    useEffect(() => {
        if (!open) return;
        const listener = () => onCloseRef.current();
        window.addEventListener(EVENT_NAME, listener);
        return () => window.removeEventListener(EVENT_NAME, listener);
    }, [open]);
};
