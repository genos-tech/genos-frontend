import { useState } from "react";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import { Box, Sheet, Stack, Typography } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";
import { Panel } from "@xyflow/react";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { Clickable } from "../../../../components/ui/Clickable";
import { touchTargetSx } from "../../../../components/ui/touchTargets";
import { useIsMobile } from "../../../../hooks/common/useIsMobile";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { purplePalette } from "../../../../theme/purplePalette";

// Bottom-left floating legend. Explains the edge grammar:
//   - Solid purple line = parent-child structure
//   - Dashed amber arrow = blocking dependency
// Collapsible so it doesn't compete with the diagram on small
// screens. Sits inside React Flow's <Panel> so it stays pinned to
// the corner during pan/zoom.
export const DiagramLegend = () => {
    const { mode } = useColorScheme();
    const { t } = useTranslation(withTasks);
    const isDark = mode === "dark";
    const P = isDark ? purplePalette.dark : purplePalette.light;
    // Closed to start on a phone, where an open legend covers the cards (MIP-3174). What the
    // person chose wins over that.
    const isMobile = useIsMobile();
    const [choice, setOpen] = useState<boolean | null>(null);
    const open = choice ?? !isMobile;

    return (
        <Panel position="bottom-left" style={{ marginBottom: 12, marginLeft: 12 }}>
            <Sheet
                variant="outlined"
                sx={{
                    background: P.surface,
                    border: `1px solid ${P.border}`,
                    borderRadius: "10px",
                    boxShadow: P.shadowSoft,
                    backdropFilter: "blur(6px)",
                    overflow: "hidden",
                    minWidth: open ? 184 : "auto",
                    transition: "min-width 0.2s ease",
                }}
            >
                <Clickable
                    aria-expanded={open}
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        flexDirection: "row",
                        gap: 0.5,
                        px: 1.25,
                        py: 0.6,
                        // The toggle is the whole header: 44px high on a touch screen (MIP-1455).
                        ...touchTargetSx("&"),
                        cursor: "pointer",
                        background: open ? "transparent" : P.hoverBg,
                        "&:hover": { background: P.hoverBg },
                    }}
                    onActivate={() => setOpen(!open)}
                >
                    <HelpOutlineRoundedIcon sx={{ fontSize: 14, color: P.textMuted }} />
                    <Typography
                        level="body-xs"
                        sx={{
                            fontWeight: 700,
                            color: P.textMuted,
                            letterSpacing: "0.06em",
                            textTransform: "uppercase",
                            fontSize: "0.65rem",
                            flex: 1,
                        }}
                    >
                        {t.tasks.diagram.legend.title}
                    </Typography>
                    <AppTooltip
                        placement="right"
                        title={
                            open
                                ? t.tasks.diagram.tooltips.collapse
                                : t.tasks.diagram.tooltips.expand
                        }
                    >
                        {/* Only the sign: the whole header is the button, and a button
                            may not hold another one. */}
                        <Box
                            aria-hidden="true"
                            component="span"
                            sx={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                width: 18,
                                height: 18,
                                // As high as the header on a touch screen (MIP-1455).
                                "@media (pointer: coarse)": { width: 44, height: 44 },
                                color: P.textMuted,
                                opacity: 0.7,
                                fontSize: "0.65rem",
                                lineHeight: 1,
                            }}
                        >
                            {open ? "−" : "+"}
                        </Box>
                    </AppTooltip>
                </Clickable>
                {open && (
                    <Stack
                        spacing={0.5}
                        sx={{ px: 1.25, py: 0.75, borderTop: `1px solid ${P.border}` }}
                    >
                        <Stack alignItems="center" direction="row" spacing={0.75}>
                            <Box
                                sx={{
                                    width: 28,
                                    height: 2,
                                    background: "var(--gp-brand-700)",
                                    borderRadius: 1,
                                    flexShrink: 0,
                                }}
                                aria-hidden
                            />
                            <Typography
                                level="body-xs"
                                sx={{ color: P.text, fontWeight: 500, fontSize: "0.7rem" }}
                            >
                                {t.tasks.diagram.legend.parentChild}
                            </Typography>
                        </Stack>
                        <Stack alignItems="center" direction="row" spacing={0.75}>
                            <Box
                                sx={{
                                    width: 22,
                                    height: 0,
                                    borderTop: "2px dashed #f97316",
                                    flexShrink: 0,
                                }}
                                aria-hidden
                            />
                            <Typography
                                sx={{ color: "#f97316", fontWeight: 700, lineHeight: 1 }}
                                aria-hidden
                            >
                                ▸
                            </Typography>
                            <Typography
                                level="body-xs"
                                sx={{ color: P.text, fontWeight: 500, fontSize: "0.7rem" }}
                            >
                                {t.tasks.diagram.legend.blocks}
                            </Typography>
                        </Stack>
                        <Stack alignItems="center" direction="row" spacing={0.75}>
                            <Box
                                sx={{
                                    width: 28,
                                    border: `1px dashed ${P.textMuted}`,
                                    height: 8,
                                    opacity: 0.7,
                                    borderRadius: "2px",
                                    flexShrink: 0,
                                }}
                                aria-hidden
                            />
                            <Typography
                                level="body-xs"
                                sx={{ color: P.text, fontWeight: 500, fontSize: "0.7rem" }}
                            >
                                {t.tasks.diagram.legend.externalTask}
                            </Typography>
                        </Stack>
                    </Stack>
                )}
            </Sheet>
        </Panel>
    );
};
