import { useId, useRef, type KeyboardEvent } from "react";
import { Box, Input, Option, Select, Typography } from "@mui/joy";

import { PlainButton } from "../../../components/ui/PlainButton";
import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../theme/tokens";
import type { RepeatFrequency, RepeatRule } from "../../../types/tasks";
import { weekdayName } from "../../schedules/scheduleFormat";

const FREQUENCIES: readonly RepeatFrequency[] = ["daily", "weekdays", "weekly", "monthly"];
const DAYS_BEFORE = [0, 1, 3, 7] as const;
const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;

type Props = { rule: RepeatRule; disabled: boolean; onChange: (rule: RepeatRule) => void };

/** One choice of a row: the picked one is tinted and framed. */
const choiceSx = (picked: boolean) => ({
    ...type("body-sm"),
    minHeight: g.control.md,
    fontWeight: 500,
    textAlign: "center",
    borderRadius: g.radius.sm,
    border: `1px solid ${picked ? g.accent.border : "transparent"}`,
    color: picked ? g.accent.text : g.text.primary,
    background: picked ? g.accent.subtle : "none",
    "&:hover:not(:disabled)": picked ? {} : { background: g.hover },
    "&:disabled": { opacity: 0.6, cursor: "default" },
    "&:focus-visible": focusRing,
    "@media (pointer: coarse)": { minHeight: 44 },
});

/** Two letters where the language's short name is long ("Mo"), the short name where it is not. */
const dayLetters = (day: number, locale: string): string => {
    const short = weekdayName(day, locale, "short");
    return /^(en|es|fr)/.test(locale) ? short.slice(0, 2) : short;
};

const FrequencyRow = ({ rule, disabled, onChange }: Props) => {
    const { t } = useTranslation(withTasks);
    const s = t.tasks.repeat;
    const refs = useRef<(HTMLButtonElement | null)[]>([]);
    const pick = (i: number) => {
        const at = (i + FREQUENCIES.length) % FREQUENCIES.length;
        onChange({ ...rule, frequency: FREQUENCIES[at] });
        refs.current[at]?.focus();
    };
    const onKeyDown = (e: KeyboardEvent, i: number) => {
        const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
        if (e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight")) pick(i + 1);
        else if (e.key === "ArrowUp" || e.key === (rtl ? "ArrowRight" : "ArrowLeft")) pick(i - 1);
        else if (e.key === "Home") pick(0);
        else if (e.key === "End") pick(FREQUENCIES.length - 1);
        else return;
        e.preventDefault();
    };
    return (
        <Box
            aria-label={s.howOften}
            role="radiogroup"
            sx={{
                display: "flex",
                flexWrap: "wrap",
                gap: 0.5,
                p: 0.5,
                borderRadius: g.radius.md,
                background: g.bg.subtle,
            }}
        >
            {FREQUENCIES.map((value, i) => {
                const picked = value === rule.frequency;
                return (
                    <PlainButton
                        key={value}
                        ref={(el) => {
                            refs.current[i] = el;
                        }}
                        aria-checked={picked}
                        disabled={disabled}
                        role="radio"
                        sx={{ ...choiceSx(picked), flex: "1 1 auto", px: 1, whiteSpace: "nowrap" }}
                        tabIndex={picked ? 0 : -1}
                        onClick={() => onChange({ ...rule, frequency: value })}
                        onKeyDown={(e) => onKeyDown(e, i)}
                    >
                        {s[value]}
                    </PlainButton>
                );
            })}
        </Box>
    );
};

const WeekRow = ({ rule, disabled, onChange }: Props) => {
    const { t, locale } = useTranslation(withTasks);
    return (
        <Box
            aria-label={t.tasks.repeat.onTheseDays}
            role="group"
            sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 0.5 }}
        >
            {WEEK.map((day) => {
                const picked = rule.weekdays.includes(day);
                return (
                    <PlainButton
                        key={day}
                        aria-label={weekdayName(day, locale, "long")}
                        aria-pressed={picked}
                        disabled={disabled}
                        sx={{ ...choiceSx(picked), overflow: "hidden", textOverflow: "ellipsis" }}
                        onClick={() =>
                            onChange({
                                ...rule,
                                weekdays: picked
                                    ? rule.weekdays.filter((d) => d !== day)
                                    : [...rule.weekdays, day].sort((a, b) => a - b),
                            })
                        }
                    >
                        {dayLetters(day, locale)}
                    </PlainButton>
                );
            })}
        </Box>
    );
};

const rowSx = { display: "flex", alignItems: "center", gap: 1 } as const;
const labelSx = { ...type("body-sm"), color: g.text.secondary, flexShrink: 0, width: 96 } as const;

export const RepeatRuleFields = ({ rule, disabled, onChange }: Props) => {
    const { t } = useTranslation(withTasks);
    const s = t.tasks.repeat;
    const dayId = useId();
    const createId = useId();
    const props = { rule, disabled, onChange };
    return (
        <>
            <FrequencyRow {...props} />
            {rule.frequency === "weekly" && <WeekRow {...props} />}
            {rule.frequency === "monthly" && (
                <Box sx={rowSx}>
                    <Typography component="label" htmlFor={dayId} sx={labelSx}>
                        {s.onDay}
                    </Typography>
                    <Input
                        disabled={disabled}
                        error={rule.monthDay === null}
                        size="sm"
                        sx={{ width: 80 }}
                        type="number"
                        value={rule.monthDay ?? ""}
                        slotProps={{
                            input: { id: dayId, min: 1, max: 31, step: 1, inputMode: "numeric" },
                        }}
                        onChange={(e) => {
                            const day = Number(e.target.value);
                            const good = Number.isInteger(day) && day >= 1 && day <= 31;
                            // A number that is no day of a month is not taken over.
                            if (e.target.value === "") onChange({ ...rule, monthDay: null });
                            else if (good) onChange({ ...rule, monthDay: day });
                        }}
                    />
                </Box>
            )}
            {(rule.frequency === "weekly" || rule.frequency === "monthly") && (
                <Box sx={rowSx}>
                    <Typography
                        component="label"
                        htmlFor={createId}
                        id={`${createId}-label`}
                        sx={labelSx}
                    >
                        {s.createIt}
                    </Typography>
                    <Select
                        disabled={disabled}
                        size="sm"
                        sx={{ minWidth: 150 }}
                        value={rule.daysBefore}
                        slotProps={{
                            button: {
                                id: createId,
                                "aria-labelledby": `${createId}-label ${createId}`,
                            },
                        }}
                        onChange={(_, value) => {
                            if (value !== null) onChange({ ...rule, daysBefore: value });
                        }}
                    >
                        {DAYS_BEFORE.map((days) => (
                            <Option key={days} value={days}>
                                {days === 0 ? s.onThatDay : fmt(s.daysBefore, { count: days })}
                            </Option>
                        ))}
                    </Select>
                </Box>
            )}
        </>
    );
};
