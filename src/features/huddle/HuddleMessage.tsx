import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import HeadsetMicRoundedIcon from "@mui/icons-material/HeadsetMicRounded";
import { Box, Button } from "@mui/joy";

import { useTranslation } from "../../i18n";
import { withHuddle } from "../../i18n/sections/huddle";
import { g, type } from "../../theme/tokens";
import type { CallMessage } from "./callMessage";
import { Control } from "./HuddleControls";

type Props = {
    message: CallMessage;
    /** The mini window: small and centred, with no headset in front. */
    compact?: boolean;
};

/** A message of the call with its button, as each of its windows draws it. */
export const HuddleMessage = ({ message, compact }: Props) => {
    const { t } = useTranslation(withHuddle);
    return (
        <Box
            sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: compact ? "center" : "flex-start",
                flexWrap: compact ? "wrap" : "nowrap",
                gap: compact ? 0.75 : 1,
                minWidth: 0,
                minHeight: compact ? 0 : 48,
            }}
        >
            {!compact && (
                <HeadsetMicRoundedIcon
                    sx={{ fontSize: 18, flexShrink: 0, color: g.text.secondary }}
                />
            )}
            <Box
                sx={{
                    ...type(compact ? "body-xs" : "body-sm"),
                    flex: compact ? undefined : 1,
                    minWidth: 0,
                    textAlign: compact ? "center" : undefined,
                    color: g.text.primary,
                }}
            >
                {message.text}
            </Box>
            {message.action && (
                <Button
                    size="sm"
                    variant="outlined"
                    sx={{
                        flexShrink: 0,
                        "@media (pointer: coarse)": { minHeight: 44 },
                    }}
                    onClick={message.action.onClick}
                >
                    {message.action.label}
                </Button>
            )}
            {message.onClose && (
                <Control
                    icon={<CloseRoundedIcon />}
                    label={t.huddle.messages.close}
                    onClick={message.onClose}
                />
            )}
        </Box>
    );
};
