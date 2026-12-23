import { useEffect, useState } from "react";
import NotificationsActiveRounded from "@mui/icons-material/NotificationsActiveRounded";
import { Box, Typography } from "@mui/joy";

import { Toast } from "../../components/ui/feedback/Toast";
import { InfoTip } from "../../components/ui/InfoTip";
import { useTranslation } from "../../i18n";
import { g, type } from "../../theme/tokens";
import { dismissBrowserNotifyHint, isBrowserNotifyHintDue } from "./browserNotifyHint";

/**
 * Says once, in the desktop app only, that a browser on the same computer may show the same
 * notification, and where to turn the browser's off (MIP-3502). It comes after the app raised a
 * notification itself, the next time the person looks at the window, and stays until closed.
 * It is a top banner, so it does not sit on a message being typed.
 */
export const DesktopBrowserNotifyHint = ({ userId }: { userId: string | undefined }) => {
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

    if (!userId || shownTo !== userId) return null;

    const text = t.services.notifications.desktopBrowserHint;

    return (
        <Toast
            duration={null}
            icon={<NotificationsActiveRounded />}
            placement="top"
            open
            onClose={() => {
                dismissBrowserNotifyHint(userId);
                setShownTo(null);
            }}
        >
            <Typography sx={{ ...type("title-sm"), color: g.text.primary }}>
                {text.title}
            </Typography>
            <Typography sx={{ ...type("body-sm"), color: g.text.secondary }}>
                {text.body}
            </Typography>
            <Box sx={{ ...type("body-sm"), color: g.text.secondary }}>
                <InfoTip placement="bottom" title={text.tip}>
                    {text.why}
                </InfoTip>
            </Box>
        </Toast>
    );
};
