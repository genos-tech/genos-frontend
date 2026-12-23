import DateRangeRoundedIcon from "@mui/icons-material/DateRangeRounded";
import EventRoundedIcon from "@mui/icons-material/EventRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import RadioButtonUncheckedRoundedIcon from "@mui/icons-material/RadioButtonUncheckedRounded";
import { Box } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { fmt, useTranslation } from "../../../../i18n";
import { focusRing, g } from "../../../../theme/tokens";

type TodoUpcomingRowProps = {
    open: boolean;
    days: number;
    todos: number;
    onToggle: () => void;
};

/**
 * The one row that stands for every day after today (MIP-3412). A real button: Enter and Space
 * toggle it, `aria-expanded` says which way it is. The shape carries the meaning: the calendar of every future day,
 * the day count and the to-do count each with its own icon, and a chevron that turns when the
 * days are open; the sentence lives in the tooltip and in the accessible name.
 */
export const TodoUpcomingRow = ({ open, days, todos, onToggle }: TodoUpcomingRowProps) => {
    const { t } = useTranslation();
    const copy = t.chat.todoPane.upcoming;
    const daysText = fmt(copy.days, { count: days });
    const todosText = fmt(copy.todos, { count: todos });
    const summary = `${copy.title} · ${daysText} · ${todosText}`;

    return (
        <Box sx={{ py: 0.5, px: "5%" }} data-todo-upcoming>
            <Box
                aria-expanded={open}
                aria-label={summary}
                component="button"
                type="button"
                sx={{
                    all: "unset",
                    boxSizing: "border-box",
                    width: "100%",
                    minHeight: g.row.default,
                    "@media (pointer: coarse)": { minHeight: g.row.comfortable },
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    px: 1.5,
                    cursor: "pointer",
                    borderRadius: "12px",
                    border: "1px dashed",
                    borderColor: g.accent.border,
                    backgroundColor: open ? "transparent" : g.accent.subtle,
                    color: g.text.primary,
                    transition: `background-color ${g.motion.fast} ${g.ease}`,
                    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                    "&:hover": { backgroundColor: g.hover },
                    "&:focus-visible": focusRing,
                }}
                onClick={onToggle}
            >
                <EventRoundedIcon sx={{ fontSize: 20, color: g.accent.text }} />
                <Box
                    sx={{
                        fontSize: "0.875rem",
                        fontWeight: 600,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }}
                >
                    {copy.title}
                </Box>
                <Box sx={{ display: "flex", gap: 0.75, ml: "auto", flexShrink: 0 }}>
                    <AppTooltip title={daysText}>
                        <Box sx={countSx(g.text.secondary)}>
                            <DateRangeRoundedIcon sx={{ fontSize: 14 }} />
                            {days}
                        </Box>
                    </AppTooltip>
                    <AppTooltip title={todosText}>
                        <Box sx={countSx(g.text.secondary)}>
                            <RadioButtonUncheckedRoundedIcon sx={{ fontSize: 14 }} />
                            {todos}
                        </Box>
                    </AppTooltip>
                </Box>
                <ExpandMoreRoundedIcon
                    sx={{
                        fontSize: 22,
                        color: g.text.secondary,
                        flexShrink: 0,
                        transform: open ? "rotate(180deg)" : "none",
                        transition: `transform ${g.motion.fast} ${g.ease}`,
                        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
                    }}
                />
            </Box>
        </Box>
    );
};

const countSx = (color: string) => ({
    display: "inline-flex",
    alignItems: "center",
    gap: 0.5,
    px: 1,
    py: 0.25,
    borderRadius: "6px",
    fontSize: "0.7rem",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
    color,
    background: g.hover,
});
