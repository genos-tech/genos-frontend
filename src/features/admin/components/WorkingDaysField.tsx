import { useEffect, useRef, useState } from "react";
import { Box, FormLabel, Typography } from "@mui/joy";

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { InfoTip } from "../../../components/ui/InfoTip";
import { useTranslation } from "../../../i18n";
import { focusRing, g, type } from "../../../theme/tokens";
import { cleanWorkingDays } from "../../tasks/diagram/utils/workingDays";

type Props = {
    /** ISO weekdays, 1 = Monday ... 7 = Sunday; Monday to Friday when absent. */
    value: readonly number[] | undefined;
    /** The project's owner or an editor. Others see the days and cannot change them. */
    canEdit: boolean;
    /** Saves the days. Resolves false when refused; `onError` then has the reason. */
    onSave: (days: number[], onError: (message: string) => void) => Promise<boolean>;
    /** Scroll here, focus the week and ring it for a moment: the person came for this row. */
    spotlight?: boolean;
};

/** A Monday, so day `i` of the week is this plus `i`. */
const MONDAY = Date.UTC(2024, 0, 1);
const DAY_MS = 86_400_000;

/**
 * The project's working days as a week of seven toggles (MIP-3182): filled days are worked,
 * dashed ones are off. Each press saves. The last day left cannot be turned off.
 */
export const WorkingDaysField = ({ value, canEdit, onSave, spotlight }: Props) => {
    const { t, locale } = useTranslation();
    const text = t.admin.projectProfile;
    const saved = cleanWorkingDays(value);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const format = (day: number, weekday: "short" | "long") =>
        new Intl.DateTimeFormat(locale, { weekday, timeZone: "UTC" }).format(
            MONDAY + (day - 1) * DAY_MS
        );

    const rowRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        if (!spotlight) return;
        rowRef.current?.querySelector("button")?.focus({ preventScroll: true });
        rowRef.current?.scrollIntoView?.({ block: "center" });
    }, [spotlight]);

    const toggle = async (day: number) => {
        const next = saved.includes(day)
            ? saved.filter((d) => d !== day)
            : [...saved, day].sort((a, b) => a - b);
        setBusy(true);
        setError(null);
        await onSave(next, setError);
        setBusy(false);
    };

    return (
        <Box
            ref={rowRef}
            data-spotlight={spotlight || undefined}
            sx={{
                mb: 2,
                ...(spotlight && {
                    position: "relative",
                    // The ring fades; with reduced motion it stays, still.
                    "&::after": {
                        content: '""',
                        position: "absolute",
                        inset: -8,
                        border: `2px solid ${g.accent.border}`,
                        borderRadius: g.radius.md,
                        pointerEvents: "none",
                        animation: "workingDaysRing 3s ease-in forwards",
                    },
                    "@keyframes workingDaysRing": { "70%": { opacity: 1 }, to: { opacity: 0 } },
                    "@media (prefers-reduced-motion: reduce)": {
                        "&::after": { animation: "none" },
                    },
                }),
            }}
        >
            <FormLabel
                id="project-working-days"
                sx={{
                    ...type("caption"),
                    color: g.text.secondary,
                    fontWeight: 600,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    mb: 0.5,
                }}
            >
                <InfoTip title={text.workingDaysTip}>{text.workingDays}</InfoTip>
            </FormLabel>
            <Box
                aria-labelledby="project-working-days"
                role="group"
                // The week stays on one line, also on a phone.
                sx={{
                    display: "grid",
                    gridTemplateColumns: "repeat(7, minmax(0, 48px))",
                    gap: 0.5,
                }}
            >
                {[1, 2, 3, 4, 5, 6, 7].map((day) => {
                    const on = saved.includes(day);
                    const last = on && saved.length === 1;
                    const locked = !canEdit || busy || last;
                    const button = (
                        <Box
                            aria-disabled={locked || undefined}
                            aria-label={format(day, "long")}
                            aria-pressed={on}
                            component="button"
                            type="button"
                            sx={{
                                ...type("body-sm"),
                                fontFamily: "inherit",
                                touchAction: "manipulation",
                                fontWeight: on ? 600 : 400,
                                width: "100%",
                                minWidth: 0,
                                minHeight: 40,
                                px: 0,
                                // Some languages' short names are whole words: smaller on a
                                // phone, so seven still fit.
                                fontSize: { xs: type("caption").fontSize, sm: undefined },
                                borderRadius: g.radius.md,
                                cursor: locked ? "default" : "pointer",
                                border: `1px ${on ? "solid" : "dashed"} ${
                                    on ? g.accent.border : g.border.strong
                                }`,
                                background: on ? g.accent.subtle : "transparent",
                                color: on ? g.accent.text : g.text.secondary,
                                "&:hover": locked ? undefined : { background: g.hover },
                                "&:focus-visible": focusRing,
                            }}
                            onClick={() => {
                                if (!locked) void toggle(day);
                            }}
                        >
                            {format(day, "short")}
                        </Box>
                    );
                    return last && canEdit ? (
                        <AppTooltip key={day} title={text.workingDaysLast}>
                            {button}
                        </AppTooltip>
                    ) : (
                        <Box key={day} component="span" sx={{ display: "flex" }}>
                            {button}
                        </Box>
                    );
                })}
            </Box>
            {error && (
                <Typography level="body-xs" role="alert" sx={{ color: g.danger.text, mt: 0.5 }}>
                    {error}
                </Typography>
            )}
        </Box>
    );
};
