import { Box, Button, Typography } from "@mui/joy";

import { useTranslation } from "../../../../i18n";
import type { PmCardFilterHandle } from "../../hooks/usePmCardFilter";
import { DEFAULT_PM_FILTER_STATE } from "../../utils/pmCardFilter";

/** What the chat shows when the filter keeps none of its cards. */
export const PmFilterEmpty = ({ handle }: { handle: PmCardFilterHandle }) => {
    const { t } = useTranslation();
    const words = t.chat.pmFilter;
    return (
        <Box
            data-testid="pm-filter-empty"
            sx={{
                alignItems: "center",
                display: "flex",
                flex: 1,
                flexDirection: "column",
                gap: 1,
                justifyContent: "center",
                minHeight: 0,
                p: 3,
                textAlign: "center",
            }}
        >
            <Typography level="title-md">{words.emptyTitle}</Typography>
            <Typography level="body-sm" sx={{ color: "text.tertiary", maxWidth: 360 }}>
                {words.emptyHint}
            </Typography>
            <Button
                size="sm"
                variant="soft"
                onClick={() => handle.setState(DEFAULT_PM_FILTER_STATE)}
            >
                {words.showAll}
            </Button>
        </Box>
    );
};
