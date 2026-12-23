import EditCalendarRoundedIcon from "@mui/icons-material/EditCalendarRounded";
import { Box, IconButton } from "@mui/joy";

import { AppTooltip } from "../../../../components/ui/AppTooltip";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { focusRing, g } from "../../../../theme/tokens";
import {
    requestProjectProfile,
    useCanOpenProjectProfile,
} from "../../../admin/services/projectProfileLink";
import { cleanWorkingDays, DEFAULT_WORKING_DAYS, WorkingDays } from "../utils/workingDays";

/**
 * The task graph header's way to the project's working days (MIP-3201). With days other than
 * Monday to Friday it also draws the week, Monday first: a tall bar is worked, a stub is off.
 */
export const WorkingDaysChip = ({
    projectId,
    workingDays,
    hostZIndex,
}: {
    projectId: number;
    workingDays: WorkingDays | undefined;
    hostZIndex: number;
}) => {
    const { t, locale } = useTranslation(withTasks);
    const canOpen = useCanOpenProjectProfile(projectId);
    if (!canOpen) return null;
    const label = t.tasks.diagram.tooltips.changeWorkingDays;
    const days = cleanWorkingDays(workingDays);
    const custom = days.join() !== DEFAULT_WORKING_DAYS.join();
    // The drawn week is for the eye; the name says the same days. 2024-01-01 was a Monday.
    const dayName = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
    const name = custom
        ? `${label} (${new Intl.ListFormat(locale, { type: "unit" }).format(
              days.map((day) => dayName.format(Date.UTC(2024, 0, day)))
          )})`
        : label;
    return (
        <AppTooltip placement="bottom" title={label}>
            <IconButton
                aria-label={name}
                color="neutral"
                data-testid="working-days-chip"
                size="sm"
                variant="plain"
                sx={{
                    flexShrink: 0,
                    gap: 0.75,
                    px: custom ? 0.75 : undefined,
                    color: g.text.secondary,
                    touchAction: "manipulation",
                    "&:hover": { color: g.text.primary },
                    "&:focus-visible": focusRing,
                }}
                onClick={() =>
                    requestProjectProfile({ projectId, hostZIndex, focusSection: "workingDays" })
                }
            >
                <EditCalendarRoundedIcon />
                {custom && (
                    // Runs the way the profile's week does, also right to left.
                    <Box
                        aria-hidden="true"
                        component="span"
                        data-testid="working-days-marker"
                        sx={{ display: "inline-flex", alignItems: "flex-end", gap: "2px" }}
                    >
                        {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                            <Box
                                key={day}
                                component="span"
                                data-on={days.includes(day)}
                                sx={{
                                    width: "3px",
                                    height: days.includes(day) ? "12px" : "4px",
                                    borderRadius: "1px",
                                    background: "currentColor",
                                    opacity: days.includes(day) ? 1 : 0.45,
                                }}
                            />
                        ))}
                    </Box>
                )}
            </IconButton>
        </AppTooltip>
    );
};
