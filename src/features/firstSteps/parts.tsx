/** The building blocks of the first-steps pages (MIP-4187). */
import { forwardRef, type ReactNode } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import { Box, Button, Stack, Typography } from "@mui/joy";

import { visuallyHidden } from "../../components/ui/a11y/visuallyHidden";
import { useCopyText } from "../../hooks/common/useCopyText";
import { useTranslation } from "../../i18n";
import { withFirstSteps } from "../../i18n/sections/firstSteps";
import { g, rem } from "../../theme/tokens";

/** The step's title. It takes the focus when a step opens, so it is read out first. */
export const StepHeading = forwardRef<HTMLHeadingElement, { children: ReactNode }>(
    ({ children }, ref) => (
        <Typography
            ref={ref}
            component="h1"
            tabIndex={-1}
            sx={{
                color: g.text.primary,
                fontSize: { xs: rem(24), sm: rem(28) },
                fontWeight: 600,
                letterSpacing: "-0.02em",
                lineHeight: 1.2,
                mb: 1,
                outline: "none",
                textWrap: "balance",
            }}
        >
            {children}
        </Typography>
    )
);
StepHeading.displayName = "StepHeading";

export const Lead = ({ children }: { children: ReactNode }) => (
    <Typography level="body-md" sx={{ color: g.text.secondary, mb: 2.5 }}>
        {children}
    </Typography>
);

/** A bordered block; `title` is its own small heading. */
export const Card = ({ title, children }: { title?: string; children: ReactNode }) => (
    <Box
        sx={{
            bgcolor: g.surface.default,
            border: `1px solid ${g.border.default}`,
            borderRadius: g.radius.lg,
            mb: 1.5,
            minWidth: 0,
            px: 2,
            py: 1.75,
        }}
    >
        {title && (
            <Typography component="h2" level="title-md" sx={{ mb: 0.75 }}>
                {title}
            </Typography>
        )}
        {children}
    </Box>
);

export const Note = ({ children }: { children: ReactNode }) => (
    <Typography level="body-sm" sx={{ color: g.text.secondary, mb: 1.25 }}>
        {children}
    </Typography>
);

/** One of several answers: a whole row to press. */
export const Choice = ({
    title,
    note,
    loading,
    onClick,
}: {
    title: string;
    note: string;
    loading?: boolean;
    onClick: () => void;
}) => (
    <Button
        color="neutral"
        loading={loading}
        loadingPosition="end"
        variant="outlined"
        sx={{
            bgcolor: g.surface.default,
            borderColor: g.border.default,
            borderRadius: g.radius.lg,
            display: "flex",
            gap: 1.5,
            justifyContent: "space-between",
            px: 2,
            py: 1.75,
            textAlign: "start",
            width: "100%",
            "&:hover": { borderColor: g.accent.solid },
        }}
        onClick={onClick}
    >
        <Box component="span" sx={{ display: "block", minWidth: 0 }}>
            <Typography component="span" level="title-md" sx={{ display: "block" }}>
                {title}
            </Typography>
            <Typography
                component="span"
                level="body-sm"
                sx={{ color: g.text.secondary, display: "block", fontWeight: 400 }}
            >
                {note}
            </Typography>
        </Box>
    </Button>
);

const CopyButton = ({
    state,
    ariaLabel,
    onClick,
}: {
    state: "idle" | "copied" | "failed";
    ariaLabel: string;
    onClick: () => void;
}) => {
    const { t } = useTranslation(withFirstSteps);
    const s = t.firstSteps;
    return (
        <>
            <Button
                aria-label={ariaLabel}
                color="neutral"
                size="sm"
                sx={{ flexShrink: 0, minHeight: g.control.lg }}
                variant="outlined"
                startDecorator={
                    state === "copied" ? (
                        <CheckRoundedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
                    ) : (
                        <ContentCopyRoundedIcon aria-hidden="true" sx={{ fontSize: 16 }} />
                    )
                }
                onClick={onClick}
            >
                {state === "copied" ? s.copied : s.copy}
            </Button>
            <Box aria-live="polite" role="status" sx={visuallyHidden}>
                {state === "copied" ? s.copied : ""}
            </Box>
        </>
    );
};

const CopyFailed = () => {
    const { t } = useTranslation(withFirstSteps);
    return (
        <Typography level="body-xs" role="status" sx={{ color: g.warning.text, mt: 0.5 }}>
            {t.firstSteps.copyFailed}
        </Typography>
    );
};

/**
 * Text to paste somewhere else, real and selectable, with its Copy button. `plain` is a sentence
 * (the page's font, its own direction); without it the text is a command and stays left to right.
 */
export const CopyBlock = ({
    text,
    ariaLabel,
    plain,
}: {
    text: string;
    ariaLabel: string;
    plain?: boolean;
}) => {
    const { ref, state, copy } = useCopyText(text);
    return (
        <Box sx={{ minWidth: 0 }}>
            <Box
                ref={ref}
                component="pre"
                dir={plain ? "auto" : "ltr"}
                translate={plain ? undefined : "no"}
                sx={{
                    bgcolor: g.bg.subtle,
                    border: `1px solid ${g.border.subtle}`,
                    borderRadius: g.radius.md,
                    color: g.text.primary,
                    fontFamily: plain ? "inherit" : g.font.mono,
                    fontSize: rem(13),
                    lineHeight: 1.6,
                    m: 0,
                    mb: 1,
                    overflowWrap: "anywhere",
                    px: 1.5,
                    py: 1.25,
                    textAlign: plain ? "start" : "left",
                    userSelect: "all",
                    whiteSpace: "pre-wrap",
                }}
            >
                {text}
            </Box>
            <CopyButton ariaLabel={ariaLabel} state={state} onClick={() => void copy()} />
            {state === "failed" && <CopyFailed />}
        </Box>
    );
};

/** One example job: its sentence, and Copy beside it. */
export const CopyRow = ({ text, ariaLabel }: { text: string; ariaLabel: string }) => {
    const { ref, state, copy } = useCopyText(text);
    return (
        <Box
            component="li"
            sx={{
                borderTop: `1px solid ${g.border.subtle}`,
                listStyle: "none",
                py: 1.25,
                "&:first-of-type": { borderTop: 0, pt: 0 },
                "&:last-of-type": { pb: 0 },
            }}
        >
            <Stack alignItems="center" direction="row" spacing={1.5}>
                <Typography
                    ref={ref}
                    level="body-md"
                    sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}
                >
                    {text}
                </Typography>
                <CopyButton ariaLabel={ariaLabel} state={state} onClick={() => void copy()} />
            </Stack>
            {state === "failed" && <CopyFailed />}
        </Box>
    );
};

/** The line that says what the page waits for, or that it has arrived. */
export const WaitLine = ({
    done,
    children,
    note,
}: {
    done?: boolean;
    children: ReactNode;
    note?: string;
}) => (
    <Box
        sx={{
            alignItems: "baseline",
            bgcolor: done ? g.success.subtle : g.accent.subtle,
            borderRadius: g.radius.lg,
            columnGap: 1.5,
            display: "flex",
            flexWrap: "wrap",
            mb: 1.5,
            px: 2,
            py: 1.5,
        }}
    >
        <Typography
            level={done ? "title-md" : "body-md"}
            sx={{ color: done ? g.success.text : g.text.primary }}
        >
            {children}
        </Typography>
        {note && (
            <Typography level="body-sm" sx={{ color: g.text.secondary }}>
                {note}
            </Typography>
        )}
    </Box>
);

export const Actions = ({ children }: { children: ReactNode }) => (
    <Stack
        alignItems="center"
        direction="row"
        flexWrap="wrap"
        spacing={1.25}
        sx={{ mt: 2.25 }}
        useFlexGap
    >
        {children}
    </Stack>
);

/** "Skip for now", "Back": quiet, and still a full-size target. */
export const QuietButton = ({
    children,
    onClick,
    autoFocus,
}: {
    children: ReactNode;
    onClick: () => void;
    autoFocus?: boolean;
}) => (
    <Button
        autoFocus={autoFocus}
        color="neutral"
        variant="plain"
        sx={{
            color: g.text.secondary,
            fontWeight: 400,
            minHeight: g.control.lg,
            px: 0.75,
            textDecoration: "underline",
            textUnderlineOffset: "3px",
        }}
        onClick={onClick}
    >
        {children}
    </Button>
);
