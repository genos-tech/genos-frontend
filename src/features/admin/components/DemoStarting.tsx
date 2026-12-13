import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import ScienceRoundedIcon from "@mui/icons-material/ScienceRounded";
import { Box, Stack, Typography } from "@mui/joy";

import { Spinner } from "../../../components/ui/feedback/Skeleton";
import { useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";

/** The sign-in card while a one-click demo is being set up (MIP-3256): the demo button's flask,
 *  what is happening, and how long the account lasts. */
export const DemoStarting = () => {
    const { t } = useTranslation();
    return (
        <Stack role="status" sx={{ alignItems: "center", gap: 2.5, py: 4, textAlign: "center" }}>
            <Box
                sx={{
                    display: "grid",
                    placeItems: "center",
                    width: 96,
                    height: 96,
                    borderRadius: "50%",
                    bgcolor: g.accent.subtle,
                }}
            >
                <ScienceRoundedIcon sx={{ fontSize: 44, color: g.accent.text }} />
            </Box>
            <Typography
                component="h1"
                level="h3"
                startDecorator={<Spinner label={t.admin.auth.signIn.demoLoading} size="md" />}
                sx={{ fontWeight: 600 }}
            >
                {t.admin.auth.signIn.demoLoading}
            </Typography>
            <Stack direction="row" sx={{ gap: 1, color: g.text.secondary, maxWidth: 300 }}>
                <ScheduleRoundedIcon sx={{ fontSize: 18, color: "inherit", flexShrink: 0 }} />
                <Typography level="body-sm" sx={{ color: "inherit", textAlign: "start" }}>
                    {t.admin.auth.signIn.demoWarning}
                </Typography>
            </Stack>
        </Stack>
    );
};
