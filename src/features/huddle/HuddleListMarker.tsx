import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import { Box } from "@mui/joy";

import { fmt, useTranslation } from "../../i18n";
import { g, type } from "../../theme/tokens";
import { useLiveHuddle } from "./liveHuddles";

/** Green in the chat list: people are in a huddle now, and how many (MIP-3532). Nothing rings. */
export const HuddleListMarker = ({ channelId }: { channelId: string }) => {
    const { t } = useTranslation();
    const count = useLiveHuddle(channelId)?.participants.length ?? 0;
    if (count === 0) return null;
    return (
        <Box
            aria-label={fmt(t.chat.huddle.live, { count })}
            component="span"
            role="img"
            sx={{
                ...type("body-xs"),
                fontWeight: 500,
                display: "inline-flex",
                alignItems: "center",
                gap: 0.25,
                flexShrink: 0,
                color: g.success.text,
            }}
        >
            <HeadsetMicRoundedIcon sx={{ fontSize: 14 }} />
            {count}
        </Box>
    );
};
