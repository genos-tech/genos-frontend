import { Suspense, useId } from "react";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import { Box, Button, Chip, Link, Typography } from "@mui/joy";

import { UserAvatar } from "../../../components/ui/avatars/UserAvatar";
import { PanelLoadFailed } from "../../../components/ui/feedback/ScreenLoadFailed";
import { SkeletonLines } from "../../../components/ui/feedback/Skeleton";
import { PlainButton } from "../../../components/ui/PlainButton";
import { fmt, useTranslation } from "../../../i18n";
import { withDecisions } from "../../../i18n/sections/decisions";
import { focusRing, g, type } from "../../../theme/tokens";
import { UserProps } from "../../../types/admin";
import { lazyScreen } from "../../../utils/preloadableLazy";
import { DecidedBy, Decision, DecisionNoteRef } from "./decisionsApi";

const DecisionNoteText = lazyScreen(() => import("./DecisionNoteText"), PanelLoadFailed);

type Props = {
    decision: Decision;
    myself: UserProps;
    /** "11 Mar", written by the list. */
    dateText: string;
    open: boolean;
    /** Lit for a moment: the row a "Replaced by" link pointed at. */
    flash: boolean;
    onToggle: () => void;
    onShowReplacement: (note: DecisionNoteRef) => void;
    onOpenNote: () => void;
    onOpenTask: () => void;
    rootRef: (element: HTMLElement | null) => void;
};

const APP_NAMES: Record<string, string> = { claude: "Claude", chatgpt: "ChatGPT" };

const Who = ({ by, myself }: { by: NonNullable<DecidedBy>; myself: UserProps }) => {
    const { t } = useTranslation(withDecisions);
    const d = t.decisions;
    if (by.kind === "ai") {
        return (
            <Chip color="primary" component="span" size="sm" variant="outlined">
                {(by.app && APP_NAMES[by.app]) || d.aiApp}
            </Chip>
        );
    }
    const name = by.userId === String(myself.userId) ? d.you : by.name || d.aPerson;
    return (
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
            {by.userId && (
                <UserAvatar
                    clickable={false}
                    fallbackName={by.name}
                    showPulseDot={false}
                    size={18}
                    userId={by.userId}
                />
            )}
            <span>{name}</span>
        </Box>
    );
};

/**
 * One decision: what was chosen, why, who chose it, and where it was noted. Pressing it shows
 * the note's own words (the choices are written there) and the ways to the note and its task.
 */
export const DecisionItem = ({
    decision,
    myself,
    dateText,
    open,
    flash,
    onToggle,
    onShowReplacement,
    onOpenNote,
    onOpenTask,
    rootRef,
}: Props) => {
    const { t } = useTranslation(withDecisions);
    const d = t.decisions;
    const panelId = useId();
    const { replacedBy } = decision;
    // Wholly replaced: it is history. Changed in part: it still holds, so it keeps its colour.
    const gone = !!replacedBy && !replacedBy.inPart;

    return (
        <Box
            ref={rootRef}
            data-decision=""
            sx={{
                borderBottom: `1px solid ${g.border.subtle}`,
                backgroundColor: flash ? g.accent.subtle : "transparent",
                transition: `background-color ${g.motion.slow} ${g.ease}`,
                "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                scrollMarginBlock: "16px",
            }}
        >
            <PlainButton
                aria-controls={open ? panelId : undefined}
                aria-expanded={open}
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 0.25,
                    width: "100%",
                    minWidth: 0,
                    textAlign: "start",
                    px: 1,
                    py: 1.25,
                    borderRadius: g.radius.sm,
                    "@media (hover: hover) and (pointer: fine)": {
                        "&:hover": { background: g.hover },
                    },
                    "&:focus-visible": { ...focusRing, outlineOffset: "-2px" },
                }}
                onClick={onToggle}
            >
                <Typography
                    component="span"
                    dir="auto"
                    sx={{
                        ...type("body-md"),
                        fontWeight: 500,
                        color: gone ? g.text.tertiary : g.text.primary,
                        overflowWrap: "anywhere",
                    }}
                >
                    {decision.title}
                </Typography>
                {decision.why && (
                    <Typography
                        component="span"
                        dir="auto"
                        sx={{
                            ...type("body-sm"),
                            color: gone ? g.text.tertiary : g.text.secondary,
                            overflowWrap: "anywhere",
                        }}
                    >
                        {decision.why}
                    </Typography>
                )}
                <Box
                    component="span"
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        columnGap: 1.25,
                        rowGap: 0.25,
                        mt: 0.25,
                        ...type("body-xs"),
                        color: g.text.tertiary,
                    }}
                >
                    {decision.decidedBy && <Who by={decision.decidedBy} myself={myself} />}
                    <span>{dateText}</span>
                    {decision.projectName && <span dir="auto">{decision.projectName}</span>}
                    {decision.taskKey && <bdi>{decision.taskKey}</bdi>}
                </Box>
            </PlainButton>
            {replacedBy && (
                <Box
                    sx={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        columnGap: 0.75,
                        px: 1,
                        pb: 1,
                        ...type("body-xs"),
                        color: g.warning.text,
                    }}
                >
                    <span>{replacedBy.inPart ? d.changedInPartBy : d.replacedBy}</span>
                    <Link
                        component="button"
                        dir="auto"
                        level="body-xs"
                        sx={{ textAlign: "start", overflowWrap: "anywhere" }}
                        type="button"
                        endDecorator={
                            <ArrowForwardRoundedIcon
                                sx={{
                                    fontSize: 14,
                                    '[dir="rtl"] &': { transform: "scaleX(-1)" },
                                }}
                            />
                        }
                        onClick={() => onShowReplacement(replacedBy)}
                    >
                        {replacedBy.title}
                    </Link>
                </Box>
            )}
            {open && (
                <Box id={panelId} sx={{ px: 1, pb: 1.5 }}>
                    <Suspense fallback={<SkeletonLines label={t.common.feedback.loading} />}>
                        <DecisionNoteText myself={myself} note={decision} />
                    </Suspense>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1 }}>
                        <Button size="sm" onClick={onOpenNote}>
                            {d.openNote}
                        </Button>
                        {decision.taskKey && (
                            <Button
                                color="neutral"
                                size="sm"
                                variant="outlined"
                                onClick={onOpenTask}
                            >
                                {fmt(d.openTask, { task: decision.taskKey })}
                            </Button>
                        )}
                    </Box>
                </Box>
            )}
        </Box>
    );
};
