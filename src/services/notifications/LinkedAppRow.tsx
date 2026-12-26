import { useEffect, useState } from "react";
import { Box, Button, Switch, Typography } from "@mui/joy";

import { SettingRow } from "../../components/ui/settings/SettingRow";
import type { LinkedAppState } from "../../hooks/common/useLinkedApp";
import { useTranslation } from "../../i18n";
import { opensLinksInApp, setOpensLinksInApp } from "./openLinksInApp";
import { isTouchDevice } from "./windowInUse";

/** Genos links clicked in other programs open in the app (MIP-3779): on once the browser is linked,
 *  kept in this browser. */
const OpenLinksRow = () => {
    const { t } = useTranslation();
    const text = t.services.notifications.linkedApp;
    const [on, setOn] = useState(opensLinksInApp);
    return (
        <SettingRow
            alignItems="center"
            direction="row"
            guideId="notifications.openLinksInApp"
            justifyContent="space-between"
            spacing={2}
            sx={{ mb: 1.5 }}
        >
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography level="title-sm">{text.openLinks}</Typography>
                <Typography level="body-xs">{text.openLinksHelp}</Typography>
            </Box>
            <Switch
                checked={on}
                slotProps={{ input: { "aria-label": text.openLinks } }}
                onChange={(e) => {
                    setOpensLinksInApp(e.target.checked);
                    setOn(opensLinksInApp());
                }}
            />
        </SettingRow>
    );
};

/**
 * The Mac app and a browser on one computer show one card (MIP-3655): the link, seen and undone
 * from either side, and made from the browser. Shown only to people who have the app.
 */
export const LinkedAppRow = ({ state }: { state: LinkedAppState }) => {
    const { t } = useTranslation();
    const text = t.services.notifications.linkedApp;
    const inApp = !!window.genosDesktop;
    const { linked, running, linking, undoing, failed, appSeen, look, link, unlink } = state;
    useEffect(() => look(), [look]);
    if (!linked && (inApp || !appSeen || isTouchDevice())) return null;

    const status = () => {
        if (failed) return text.retry;
        if (linking) return text.opening;
        if (!linked) return text.offer;
        if (!running) return text.idle;
        return inApp ? text.onInApp : text.on;
    };
    const row = (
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
    return (
        <>
            {row}
            {linked && !inApp && !isTouchDevice() && <OpenLinksRow />}
        </>
    );
};
