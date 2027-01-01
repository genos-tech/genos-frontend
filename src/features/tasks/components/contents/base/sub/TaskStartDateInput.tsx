import { Button, Input, Stack } from "@mui/joy";

import { datePickerSx } from "../../../../../../components/ui/datePickerSx";
import { useTranslation } from "../../../../../../i18n";
import { withTasks } from "../../../../../../i18n/sections/tasks";
import { TaskProps } from "../../../../../../types/tasks";
import { getFormattedDateStr } from "../../../../../../utils/dateUtils";

type Props = {
    taskContent: TaskProps;
    setTaskContent: (value: TaskProps) => void;
    setTaskUpdated?: (value: boolean) => void;
    disabled?: boolean;
};

// Sibling of TaskDueDateInput for the optional start_date field. No
// today-min on the input — a start date can legitimately be in the
// past (e.g. when scheduling for a task already in progress).
export const TaskStartDateInput = (props: Props) => {
    const { taskContent, setTaskContent, setTaskUpdated, disabled } = props;
    const { t } = useTranslation(withTasks);
    return (
        <Stack alignItems="center" direction="row" justifyContent="center" spacing={1.5}>
            <Input
                color="neutral"
                disabled={disabled}
                size="sm"
                slotProps={{ input: { "aria-label": t.tasks.fields.startDate } }}
                sx={datePickerSx}
                type="date"
                value={taskContent.startDate ?? ""}
                variant="outlined"
                onChange={(e) => {
                    setTaskContent({
                        ...taskContent,
                        startDate: e.target.value
                            ? getFormattedDateStr(new Date(e.target.value))
                            : null,
                    });
                    if (setTaskUpdated) setTaskUpdated(true);
                }}
            />
            {!disabled && (
                <Button
                    color="neutral"
                    size="sm"
                    variant="outlined"
                    onClick={() => {
                        setTaskContent({ ...taskContent, startDate: null });
                        if (setTaskUpdated) setTaskUpdated(true);
                    }}
                >
                    {t.common.actions.clear}
                </Button>
            )}
        </Stack>
    );
};
