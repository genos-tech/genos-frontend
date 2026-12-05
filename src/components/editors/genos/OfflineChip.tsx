import { useEffect, useState } from "react";
import { keyframes } from "@emotion/react";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import { Box, Chip } from "@mui/joy";

import type { ConnectionStatus } from "../../../hooks/common/useCollaborativeBlockNote";
import { useTranslation } from "../../../i18n";
import { g } from "../../../theme/tokens";
import { AppTooltip } from "../../ui/AppTooltip";

/** A drop shorter than this shows nothing: a blip is back before anyone could act on it. */
export const OFFLINE_CHIP_DELAY_MS = 2000;

const pulse = keyframes`
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
`;

/**
 * "Offline, reconnecting…" in the note header while the live connection has been down for more
 * than two seconds (MIP-2790). The first connect ("connecting") is not a drop and shows nothing.
 * On a phone it is an icon: the words would leave the note's title one letter wide.
 */
export const OfflineChip = ({ status }: { status: ConnectionStatus }) => {
    const { t } = useTranslation();
    const down = status === "disconnected";
    const [lasted, setLasted] = useState(false);

    useEffect(() => {
        if (!down) return;
        const timer = window.setTimeout(() => setLasted(true), OFFLINE_CHIP_DELAY_MS);
        return () => {
            window.clearTimeout(timer);
            setLasted(false);
        };
    }, [down]);

    // The live region is there from the start, or the chip's arrival is not announced.
    return (
        <Box aria-live="polite" sx={{ display: "flex", flexShrink: 0, minWidth: 0 }}>
            {down && lasted && (
                <AppTooltip maxWidth={260} title={t.notes.editor.offlineTooltip}>
                    <Chip
                        color="neutral"
                        size="sm"
                        sx={{ fontWeight: 500, fontSize: "13px", whiteSpace: "nowrap" }}
                        tabIndex={0}
                        variant="soft"
                        startDecorator={
                            <>
                                <Box
                                    aria-hidden
                                    sx={{
                                        display: { xs: "none", sm: "block" },
                                        width: 8,
                                        height: 8,
                                        borderRadius: "50%",
                                        background: g.warning.text,
                                        animation: `${pulse} 1.6s ease-in-out infinite`,
                                        "@media (prefers-reduced-motion: reduce)": {
                                            animation: "none",
                                        },
                                    }}
                                />
                                <Box
                                    aria-hidden
                                    sx={{
                                        display: { xs: "flex", sm: "none" },
                                        color: g.warning.text,
                                    }}
                                >
                                    <CloudOffRoundedIcon sx={{ fontSize: 16 }} />
                                </Box>
                            </>
                        }
                    >
                        <Box
                            component="span"
                            sx={{
                                // Hidden from sight on a phone, still read out.
                                position: { xs: "absolute", sm: "static" },
                                width: { xs: "1px", sm: "auto" },
                                height: { xs: "1px", sm: "auto" },
                                overflow: { xs: "hidden", sm: "visible" },
                                clipPath: { xs: "inset(50%)", sm: "none" },
                                display: "inline-block",
                            }}
                        >
                            {t.notes.editor.offlineChip}
                        </Box>
                    </Chip>
                </AppTooltip>
            )}
        </Box>
    );
};
