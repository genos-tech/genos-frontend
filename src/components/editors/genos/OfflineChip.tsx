import { useEffect, useState } from "react";
import { keyframes } from "@emotion/react";
import CloudOffRoundedIcon from "@mui/icons-material/CloudOffRounded";
import { Box, Chip } from "@mui/joy";

import type {
    ConnectionStatus,
    OfflineStopped,
} from "../../../hooks/common/useCollaborativeBlockNote";
import { useTranslation } from "../../../i18n";
import { g, rem } from "../../../theme/tokens";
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
 * `stopped` says the editor will not come back by itself, and the words say so (MIP-2826).
 */
export const OfflineChip = ({
    status,
    stopped = null,
}: {
    status: ConnectionStatus;
    stopped?: OfflineStopped;
}) => {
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

    const text = {
        retrying: [t.notes.editor.offlineChip, t.notes.editor.offlineTooltip],
        unsynced: [t.notes.editor.offlineUnsyncedChip, t.notes.editor.offlineUnsyncedTooltip],
        refused: [t.notes.editor.offlineRefusedChip, t.notes.editor.offlineRefusedTooltip],
    }[stopped ?? "retrying"];

    // The live region is there from the start, or the chip's arrival is not announced.
    return (
        <Box aria-live="polite" sx={{ display: "flex", flexShrink: 0, minWidth: 0 }}>
            {down && lasted && (
                <AppTooltip maxWidth={260} title={text[1]}>
                    <Chip
                        color="neutral"
                        size="sm"
                        sx={{ fontWeight: 500, fontSize: rem(13), whiteSpace: "nowrap" }}
                        tabIndex={0}
                        variant="soft"
                        startDecorator={
                            <>
                                <Box
                                    sx={{
                                        display: { xs: "none", sm: "block" },
                                        width: 8,
                                        height: 8,
                                        borderRadius: "50%",
                                        background: g.warning.text,
                                        animation: stopped
                                            ? "none"
                                            : `${pulse} 1.6s ease-in-out infinite`,
                                        "@media (prefers-reduced-motion: reduce)": {
                                            animation: "none",
                                        },
                                    }}
                                    aria-hidden
                                />
                                <Box
                                    sx={{
                                        display: { xs: "flex", sm: "none" },
                                        color: g.warning.text,
                                    }}
                                    aria-hidden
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
                            {text[0]}
                        </Box>
                    </Chip>
                </AppTooltip>
            )}
        </Box>
    );
};
