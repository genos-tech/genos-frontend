import type { MouseEvent } from "react";
import { Box } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { focusRing, g } from "../../../theme/tokens";
import { AppTooltip } from "../AppTooltip";
import { InfoTip } from "../InfoTip";
import { invisibleHitAreaSx } from "../touchTargets";

/**
 * The plain "AI" mark of a chat message AI wrote (MIP-3517). Claude and ChatGPT show their
 * own icon instead (`ViaAppIcon`). It names no app and no key.
 *
 * In a message header it is a button with an `InfoTip`: hover, focus or a tap shows its
 * words, without acting on the bubble around it. `inList` is the chat-list row, where the
 * row is the only tap target and the mark is a labelled image.
 */
export const AiMark = ({ inList = false }: { inList?: boolean }) => {
    const { t } = useTranslation();
    const hint = t.chat.bubble.aiMarkHint;
    const size = inList ? 16 : 18;
    const sx = {
        display: "inline-flex",
        flex: "none",
        alignItems: "center",
        justifyContent: "center",
        boxSizing: "border-box",
        height: size,
        minWidth: size,
        px: "4px",
        m: 0,
        border: 0,
        borderRadius: g.radius.full,
        backgroundColor: g.accent.solid,
        color: g.accent.fg,
        fontFamily: g.font.body,
        fontSize: inList ? "0.625rem" : "0.6875rem",
        fontWeight: 600,
        lineHeight: 1,
        "&:focus-visible": focusRing,
    } as const;

    if (inList) {
        return (
            <AppTooltip disableTouchListener size="sm" title={hint}>
                <Box aria-label={hint} component="span" role="img" sx={sx}>
                    {t.chat.bubble.aiMark}
                </Box>
            </AppTooltip>
        );
    }

    return (
        <InfoTip
            title={hint}
            control={
                <Box
                    aria-label={hint}
                    component="button"
                    sx={{
                        ...sx,
                        ...invisibleHitAreaSx(),
                        cursor: "pointer",
                        touchAction: "manipulation",
                    }}
                    type="button"
                    // A press on the mark is not a press on the bubble around it.
                    onClick={(e: MouseEvent) => e.stopPropagation()}
                    onDoubleClick={(e: MouseEvent) => e.stopPropagation()}
                >
                    {t.chat.bubble.aiMark}
                </Box>
            }
        />
    );
};
