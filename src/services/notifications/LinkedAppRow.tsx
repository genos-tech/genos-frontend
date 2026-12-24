import { Box, Button, Typography } from "@mui/joy";

import { SettingRow } from "../../components/ui/settings/SettingRow";
import type { LinkedAppState } from "../../hooks/common/useLinkedApp";
import { useTranslation } from "../../i18n";
import { isTouchDevice } from "./windowInUse";

/**
 * The Mac app and a browser on one computer show one card (MIP-3655): the link, seen and undone
 * from either side, and made from the browser. Shown only to people who have the app.
 */
export const LinkedAppRow = ({ state }: { state: LinkedAppState }) => {
    const { t } = useTranslation();
    const text = t.services.notifications.linkedApp;
    const inApp = !!window.genosDesktop;
    const { linked, running, linking, undoing, failed, appSeen, link, unlink } = state;
    if (!linked && (inApp || !appSeen || isTouchDevice())) return null;

    const status = () => {
        if (failed) return text.retry;
        if (linking) return text.opening;
        if (!linked) return text.offer;
        if (!running) return text.idle;
        return inApp ? text.onInApp : text.on;
    };
    return (
        <SettingRow
            alignItems="center"
            direction="row"
            guideId="notifications.linkedApp"
            justifyContent="space-between"
            spacing={2}
            sx={{ mb: 1.5 }}
        >
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography level="title-sm">{inApp ? text.titleInApp : text.title}</Typography>
                <Typography
                    aria-live="polite"
                    color={failed ? "danger" : undefined}
                    level="body-xs"
                >
                    {status()}
                </Typography>
            </Box>
            {linked && (
                <Button
                    color="neutral"
                    loading={undoing}
                    size="sm"
                    variant="outlined"
                    onClick={unlink}
                >
                    {text.undo}
                </Button>
            )}
            {!(linked && running) && (
                <Button loading={linking} loadingPosition="start" size="sm" onClick={link}>
                    {text.use}
                </Button>
            )}
        </SettingRow>
    );
};
