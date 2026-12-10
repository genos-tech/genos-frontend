import { Box, Button, Typography } from "@mui/joy";

import { useTranslation } from "../../../../i18n";
import { fmt } from "../../../../i18n/interpolate";
import type { PmCardFilterHandle } from "../../hooks/usePmCardFilter";
import { DEFAULT_PM_FILTER_STATE } from "../../utils/pmCardFilter";

/**
 * One line under the header while a filter is in force: how much is shown, and the way out. It is
 * also where the filter says what it could not do (load, or stand aside for a card the user
 * opened), so a chat never looks empty or complete without saying why.
 */
export const PmFilterStrip = ({ handle }: { handle: PmCardFilterHandle }) => {
    const { t } = useTranslation();
    const words = t.chat.pmFilter;

    let text: string | null = null;
    let action: { label: string; run: () => void } | null = null;
    if (handle.paused) {
        text = words.paused;
        action = { label: words.resume, run: handle.resume };
    } else if (handle.failed) {
        text = words.failed;
        action = { label: words.retry, run: handle.retry };
    } else if (handle.loading) {
        text = words.loading;
    } else if (handle.filtering) {
        text = fmt(words.summary, { shown: handle.shown, total: handle.total });
        action = {
            label: words.clear,
            run: () => handle.setState(DEFAULT_PM_FILTER_STATE),
        };
    }
    if (text === null) return null;

    return (
        <Box
            data-testid="pm-filter-strip"
            role="status"
            sx={{
                alignItems: "center",
                bgcolor: "background.level1",
                borderBottom: "1px solid",
                borderColor: "divider",
                display: "flex",
                gap: 1,
                px: 2,
                py: 0.5,
            }}
        >
            <Typography level="body-xs" sx={{ flex: 1, minWidth: 0 }}>
                {text}
            </Typography>
            {action && (
                <Button size="sm" sx={{ minHeight: 24 }} variant="plain" onClick={action.run}>
                    {action.label}
                </Button>
            )}
        </Box>
    );
};
