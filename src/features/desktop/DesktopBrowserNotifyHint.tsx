import { useEffect, useState } from "react";
import NotificationsActiveRounded from "@mui/icons-material/NotificationsActiveRounded";
import { Typography } from "@mui/joy";

import { Toast } from "../../components/ui/feedback/Toast";
import type { LinkedAppState } from "../../hooks/common/useLinkedApp";
import { useTranslation } from "../../i18n";
import { g, type } from "../../theme/tokens";
import { dismissBrowserNotifyHint, isBrowserNotifyHintDue } from "./browserNotifyHint";

/**
 * Says once, in the desktop app only, that a browser on the same computer may show the same
 * notification, and how to have them come from the app only (MIP-3502). It comes after the app raised a
 * notification itself, the next time the person looks at the window, and stays until closed.
 * It is a top banner, so it does not sit on a message being typed.
 *
 * It also says what came of a link the person asked for in the browser (MIP-3655).
 */
export const DesktopBrowserNotifyHint = ({
    userId,
    linkedApp: { linked, linkResult, closeLinkResult },
}: {
    userId: string | undefined;
    linkedApp: Pick<LinkedAppState, "linked" | "linkResult" | "closeLinkResult">;
}) => {
    const { t } = useTranslation();
    const [shownTo, setShownTo] = useState<string | null>(null);

    useEffect(() => {
        if (!window.genosDesktop || !userId) return undefined;
        const onLook = () => {
            if (document.visibilityState === "visible" && isBrowserNotifyHintDue(userId)) {
                setShownTo(userId);
            }
        };
        // A start or reload with the window already in front counts as a look.
        onLook();
        document.addEventListener("visibilitychange", onLook);
        window.addEventListener("focus", onLook);
        return () => {
            document.removeEventListener("visibilitychange", onLook);
            window.removeEventListener("focus", onLook);
        };
    }, [userId]);

    const isHint = !linkResult && !linked && !!userId && shownTo === userId;
    if (!linkResult && !isHint) return null;

    const messages = t.services.notifications;
    const text = linkResult ? messages.linkedApp[linkResult] : messages.desktopBrowserHint;

    return (
        <Toast
            duration={null}
            icon={<NotificationsActiveRounded />}
            placement="top"
            open
            onClose={() => {
                // Linked, or told how: the hint has done its work.
                if (userId && linkResult !== "failed") dismissBrowserNotifyHint(userId);
                setShownTo(null);
                closeLinkResult();
            }}
        >
            <Typography sx={{ ...type("title-sm"), color: g.text.primary }}>
                {text.title}
            </Typography>
            <Typography sx={{ ...type("body-sm"), color: g.text.secondary }}>
                {text.body}
            </Typography>
        </Toast>
    );
};
