import { useId, useState } from "react";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import { Box, Button, Typography } from "@mui/joy";

import { TOUCH_TARGET } from "../../components/ui/touchTargets";
import { useTranslation } from "../../i18n";
import { withSafety } from "../../i18n/sections/safety";
import { g, type } from "../../theme/tokens";
import { useBlockActions } from "./useBlockActions";

type Props = { person: { userId: string; userName: string } };

/** Where the text box of a direct chat was, while the reader has the other person blocked. */
export const BlockedChatNotice = ({ person }: Props) => {
    const { t } = useTranslation(withSafety);
    const b = t.safety.block;
    const { unblock } = useBlockActions();
    const [working, setWorking] = useState(false);
    const lineId = useId();
    // The name keeps its own direction inside the sentence.
    const [before, after] = b.youBlocked.split("{name}");

    const release = async () => {
        setWorking(true);
        await unblock(person);
        setWorking(false);
    };

    return (
        <Box
            // The phone's floating Genos button rises above it instead of covering Unblock.
            data-fab-avoid="composer"
            data-testid="blocked-chat-notice"
            role="status"
            sx={{
                alignItems: "center",
                background: g.bg.subtle,
                border: "1px solid",
                borderColor: g.border.subtle,
                borderRadius: g.radius.md,
                display: "flex",
                flexWrap: "wrap",
                gap: 1.5,
                px: 1.5,
                py: 1,
            }}
        >
            <BlockRoundedIcon aria-hidden sx={{ color: g.text.secondary, fontSize: 18 }} />
            <Typography
                id={lineId}
                sx={{
                    ...type("body-sm"),
                    color: g.text.primary,
                    flex: 1,
                    minWidth: 160,
                    overflowWrap: "anywhere",
                }}
            >
                {before}
                <bdi>{person.userName}</bdi>
                {after}
            </Typography>
            <Button
                aria-describedby={lineId}
                color="neutral"
                loading={working}
                size="sm"
                sx={{ minHeight: { xs: TOUCH_TARGET, md: 32 } }}
                variant="outlined"
                onClick={() => void release()}
            >
                {b.unblock}
            </Button>
        </Box>
    );
};
