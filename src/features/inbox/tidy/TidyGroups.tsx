// A tidy report's lines in groups, one per question (MIP-4100). The heading is the question, as the
// server words it; the first group is open, the rest wait. A group shows a few lines and says how
// many more there are.

import { useId, useState, type MouseEvent, type ReactNode } from "react";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { Box, Typography } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { withInbox } from "../../../i18n/sections/inbox";
import { focusRing, g, rem, type } from "../../../theme/tokens";
import type { ReportProject, ReportSectionV2 } from "../utils/genosReportV2";
import { TidyRow } from "./TidyRow";

/** How many lines an open group shows before "Show more". */
export const QUESTION_ROWS = 3;

export const isQuestion = (section: ReportSectionV2): boolean =>
    section.key?.startsWith("tidy_q_") ?? false;

type Props = {
    section: ReportSectionV2;
    /** The first group starts open. */
    startOpen: boolean;
    userId?: string;
    teamId?: string;
    todayIso: string;
    onOpen: (link: string) => void;
    /** The header over a run of one project's lines, in a report about several. */
    projectHeader?: (project: ReportProject) => ReactNode;
};

export const TidyGroup = ({
    section,
    startOpen,
    userId,
    teamId,
    todayIso,
    onOpen,
    projectHeader,
}: Props) => {
    const { t } = useTranslation(withInbox);
    const c = t.inbox.report;
    const [open, setOpen] = useState(startOpen);
    const [showAll, setShowAll] = useState(false);
    const uid = useId();

    const lines = section.items.filter((item) => item.kind === "task" && item.taskId !== null);
    const closing = section.items.filter((item) => item.kind === "more");
    const hidden = showAll ? 0 : Math.max(0, lines.length - QUESTION_ROWS);
    const shown = hidden ? lines.slice(0, QUESTION_ROWS) : lines;

    return (
        <Box
            aria-labelledby={`${uid}-h`}
            component="section"
            data-report-section={section.key ?? undefined}
            sx={{
                border: "1px solid",
                borderColor: g.border.subtle,
                borderRadius: g.radius.md,
                background: g.surface.default,
                minWidth: 0,
                containerType: "inline-size",
                containerName: "tidy",
            }}
        >
            <Typography component="h4" id={`${uid}-h`} sx={{ m: 0 }}>
                <Box
                    aria-controls={`${uid}-body`}
                    aria-expanded={open}
                    component="button"
                    type="button"
                    sx={{
                        all: "unset",
                        boxSizing: "border-box",
                        width: "100%",
                        minHeight: 44,
                        px: 1.5,
                        py: 1,
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        cursor: "pointer",
                        borderRadius: g.radius.md,
                        "&:hover": { background: g.hover },
                        "&:focus-visible": { ...focusRing, outlineOffset: "-2px" },
                    }}
                    onClick={(event: MouseEvent) => {
                        event.stopPropagation();
                        setOpen((v) => !v);
                    }}
                >
                    <Box
                        aria-hidden="true"
                        component="span"
                        sx={{ fontSize: rem(18), flexShrink: 0 }}
                    >
                        {section.emoji}
                    </Box>
                    {/* The question is the point of the group: it wraps, never cut. */}
                    <Box
                        component="span"
                        dir="auto"
                        sx={{
                            ...type("title-sm"),
                            color: g.text.primary,
                            flex: 1,
                            minWidth: 0,
                            overflowWrap: "anywhere",
                        }}
                    >
                        {section.heading}
                    </Box>
                    <Box
                        component="span"
                        sx={{
                            ...type("caption"),
                            fontVariantNumeric: "tabular-nums",
                            minWidth: 20,
                            textAlign: "center",
                            px: 0.75,
                            py: 0.125,
                            borderRadius: g.radius.full,
                            background: g.hover,
                            color: g.text.secondary,
                            flexShrink: 0,
                        }}
                    >
                        {Math.max(section.total ?? 0, lines.length)}
                    </Box>
                    {open ? (
                        <ExpandLessRoundedIcon
                            aria-hidden="true"
                            sx={{ fontSize: 18, color: g.text.tertiary, flexShrink: 0 }}
                        />
                    ) : (
                        <ExpandMoreRoundedIcon
                            aria-hidden="true"
                            sx={{ fontSize: 18, color: g.text.tertiary, flexShrink: 0 }}
                        />
                    )}
                </Box>
            </Typography>
            {open && (
                <Box id={`${uid}-body`} sx={{ px: 0.5, pb: 0.5 }}>
                    <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
                        {shown.map((item, i) => (
                            <Box
                                component="li"
                                key={`${item.taskId}-${item.fix?.seen ?? ""}`}
                                sx={{
                                    borderTop: "1px solid",
                                    borderColor: g.border.subtle,
                                }}
                            >
                                {projectHeader &&
                                item.project &&
                                item.project.id !== shown[i - 1]?.project?.id
                                    ? projectHeader(item.project)
                                    : null}
                                <TidyRow
                                    item={item}
                                    teamId={teamId}
                                    todayIso={todayIso}
                                    userId={userId}
                                    onOpen={onOpen}
                                />
                            </Box>
                        ))}
                    </Box>
                    {(hidden > 0 || (showAll && lines.length > QUESTION_ROWS)) && (
                        <Box
                            component="button"
                            type="button"
                            sx={{
                                all: "unset",
                                boxSizing: "border-box",
                                ...type("body-xs"),
                                fontWeight: 500,
                                color: g.accent.text,
                                cursor: "pointer",
                                px: 1,
                                minHeight: 40,
                                display: "inline-flex",
                                alignItems: "center",
                                borderRadius: g.radius.sm,
                                "&:hover": { textDecoration: "underline" },
                                "&:focus-visible": focusRing,
                            }}
                            onClick={(event: MouseEvent) => {
                                event.stopPropagation();
                                setShowAll((v) => !v);
                            }}
                        >
                            {hidden > 0 ? fmt(c.showMore, { count: hidden }) : c.showLess}
                        </Box>
                    )}
                    {!hidden &&
                        closing.map((item) => (
                            <Typography
                                key={item.text}
                                dir="auto"
                                sx={{ ...type("body-xs"), color: g.text.tertiary, px: 1, py: 0.5 }}
                            >
                                {item.text}
                            </Typography>
                        ))}
                </Box>
            )}
        </Box>
    );
};
