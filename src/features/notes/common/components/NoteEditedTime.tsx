import { useEffect, useState } from "react";
import { Typography } from "@mui/joy";
import type { SxProps } from "@mui/joy/styles/types";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { formatRelativeTime } from "../../../../components/ui/dashboard/relativeTime";
import { fmt, useTranslation } from "../../../../i18n";
import { g } from "../../../../theme/tokens";

const TICK_MS = 30_000;

/** "Edited 5 minutes ago", with the date and time on hover. Nothing for a value that is no time. */
export const NoteEditedTime = ({ at, sx }: { at: string | undefined; sx?: SxProps }) => {
    const { t, locale } = useTranslation();
    // The wording ages while the page stays open.
    const [, setTick] = useState(0);
    useEffect(() => {
        const id = window.setInterval(() => setTick((n) => n + 1), TICK_MS);
        return () => window.clearInterval(id);
    }, []);

    const ms = Date.parse(at ?? "");
    if (Number.isNaN(ms)) return null;
    // Under a minute, and a server clock a little ahead of this one.
    const time =
        Date.now() - ms < 60_000
            ? t.notes.history.relTime.justNow
            : formatRelativeTime(ms, locale);

    return (
        <AppTooltip
            size="sm"
            title={new Date(ms).toLocaleString(locale, {
                dateStyle: "medium",
                timeStyle: "short",
            })}
        >
            <Typography
                component="time"
                dateTime={at}
                level="body-xs"
                sx={[
                    { color: g.text.secondary, whiteSpace: "nowrap" },
                    ...(Array.isArray(sx) ? sx : [sx]),
                ]}
            >
                {fmt(t.notes.header.edited, { time })}
            </Typography>
        </AppTooltip>
    );
};
