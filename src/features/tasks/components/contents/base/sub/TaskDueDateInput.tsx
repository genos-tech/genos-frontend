import { Button, Input, Stack, useColorScheme } from "@mui/joy";

import { useTranslation } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import { TaskProps } from "../../../../../../types/tasks";
import { getFormattedDateStr, getFormattedTodayDateStr } from "../../../../../../utils/dateUtils";

type TaskDueDateInputProps = {
    taskContent: TaskProps;
    setTaskContent: (value: TaskProps) => void;
    setTaskUpdated?: (value: boolean) => void;
    disabled?: boolean;
};
// A phone: the date shrinks (`minWidth: 0`) and the TBD button keeps its whole word, so the button is
// never pushed past the card edge (MIP-2868). On a wide pane nothing changes.
export const TaskDueDateInput = (props: TaskDueDateInputProps) => {
    const { taskContent, setTaskContent, setTaskUpdated, disabled } = props;
    const { mode } = useColorScheme();
    const { t } = useTranslation(withTasks);
    return (
        <Stack
            alignItems="center"
            direction="row"
            justifyContent="center"
            spacing={1.5}
            sx={{ minWidth: 0, maxWidth: "100%" }}
        >
            <Input
                color="neutral"
                disabled={disabled}
                size="sm"
                type="date"
                value={taskContent.dueDate ? taskContent.dueDate : ""}
                variant="outlined"
                slotProps={{
                    input: {
                        min: getFormattedTodayDateStr(),
                    },
                }}
                sx={{
                    minWidth: 0,
                    "& input::-webkit-calendar-picker-indicator": {
                        filter: mode === "dark" ? "invert()" : "none",
                        cursor: "pointer",
                    },
                }}
                onChange={(e) => {
                    setTaskContent({
                        ...taskContent,
                        dueDate: getFormattedDateStr(new Date(e.target.value)),
                    });
                    if (setTaskUpdated) {
                        setTaskUpdated(true);
                    }
                }}
            />
            {!disabled && (
                <Button
                    color="neutral"
                    component="a"
                    size="sm"
                    sx={{ flexShrink: 0, whiteSpace: "nowrap" }}
                    variant="outlined"
                    onClick={() => {
                        setTaskContent({
                            ...taskContent,
                            dueDate: "",
                            // Drop any cached days-left so downstream
                            // consumers (table, sprint card, IDB row) don't
                            // briefly render "Expired" for an unscheduled
                            // task while the next backend round-trip is
                            // still in flight.
                            daysLeft: undefined,
                        });
                        if (setTaskUpdated) {
                            setTaskUpdated(true);
                        }
                    }}
                >
                    {t.tasks.preview.dueDateTbd}
                </Button>
            )}
        </Stack>
    );
};
