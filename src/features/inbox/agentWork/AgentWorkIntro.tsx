import SmartToyRoundedIcon from "@mui/icons-material/SmartToyRounded";
import { Box, Button, Typography } from "@mui/joy";

import { BaseAvatar } from "../../../components/ui/avatars/BaseAvatar";
import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { g } from "../../../theme/tokens";
import { openConnectSteps } from "./openConnectSteps";

/** The tab for a person who has never connected an AI app: what it is for, and one button. */
export const AgentWorkIntro = ({ trialEndsAt }: { trialEndsAt: string | null }) => {
    const { t, locale } = useTranslation(withInbox);
    const w = t.inbox.agentWork;
    const ends = trialEndsAt ? new Date(trialEndsAt) : null;

    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                gap: 1.5,
                maxWidth: 460,
                mx: "auto",
                px: 3,
                py: 6,
            }}
        >
            <BaseAvatar aria-hidden shape="rounded" size="lg" tone="accent">
                <SmartToyRoundedIcon />
            </BaseAvatar>
            <Typography component="h2" level="title-lg">
                {w.introTitle}
            </Typography>
            <Typography level="body-md" sx={{ color: g.text.secondary }}>
                {w.introBody}
            </Typography>
            <Button onClick={openConnectSteps}>{w.introButton}</Button>
            {ends && !Number.isNaN(ends.getTime()) && (
                <Typography level="body-xs" sx={{ color: g.text.tertiary }}>
                    {fmt(w.introTrial, {
                        date: ends.toLocaleDateString(locale, { month: "long", day: "numeric" }),
                    })}
                </Typography>
            )}
        </Box>
    );
};
