import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import { Box } from "@mui/joy";

import { useTranslation } from "../../i18n";
import { g } from "../../theme/tokens";

/** The chip, in the reader's language. Not a person: it opens no profile. */
export const AiAppChip = () => {
    const { t } = useTranslation();
    return (
        <Box
            component="span"
            data-testid="mention-ai-app"
            sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.25,
                px: 0.75,
                borderRadius: "4px",
                bgcolor: g.accent.subtle,
                color: g.accent.text,
                fontWeight: 600,
                verticalAlign: "baseline",
            }}
        >
            <AutoAwesomeRoundedIcon sx={{ fontSize: "0.9em" }} aria-hidden />
            <bdi>@{t.common.editor.aiAppName}</bdi>
        </Box>
    );
};
