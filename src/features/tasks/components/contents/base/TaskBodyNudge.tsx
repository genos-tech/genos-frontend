import { useState } from "react";
import { PartialBlock } from "@blocknote/core";
import CloseIcon from "@mui/icons-material/Close";
import { Box, IconButton, Typography } from "@mui/joy";

import { useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { useProjectReadOnly } from "../../../../archive/useProjectReadOnly";
import { dismissBodyNudge, isBodyNudgeDismissed } from "../../../utils/bodyNudgeDismissals";
import { isThinTaskBody } from "../../../utils/taskBodyWords";

type TaskBodyNudgeProps = {
    taskId: number;
    userId: string;
    /** The stored body, as the task opened. */
    storedBody: PartialBlock[] | null | undefined;
    /** What the editor holds now; null until it has said. */
    editorThin: boolean | null;
    /** The viewer is the task's reporter or assignee, and the task can still be worked on. */
    eligible: boolean;
};

/**
 * One line under the title of a task that was saved with little more than its title (MIP-2784).
 *
 * Whether it takes a place is decided once, when the task opens, so it never pushes the page
 * down later. When the body gets its content, or the viewer stops being someone to remind, the
 * line only turns invisible; the space goes with the next task.
 */
export const TaskBodyNudge = (props: TaskBodyNudgeProps) => {
    const { taskId, userId, storedBody, editorThin, eligible } = props;
    const { t } = useTranslation(withTasks);
    const readOnly = useProjectReadOnly();
    const decide = () => ({
        taskId,
        placed:
            eligible &&
            !readOnly &&
            isThinTaskBody(storedBody) &&
            !isBodyNudgeDismissed(userId, taskId),
    });
    const [opened, setOpened] = useState(decide);
    if (opened.taskId !== taskId) setOpened(decide());

    if (opened.taskId !== taskId || !opened.placed) return null;
    // Closing or reassigning the task only hides the line, so nothing below it jumps.
    const hidden = editorThin === false || !eligible || readOnly;
    const copy = t.tasks.preview.bodyNudge;

    return (
        <Box
            data-testid="task-body-nudge"
            sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                mt: 1,
                visibility: hidden ? "hidden" : "visible",
            }}
        >
            <Typography
                level="body-xs"
                sx={{ color: "text.tertiary", minWidth: 0, textWrap: "balance" }}
            >
                {copy.text}
            </Typography>
            <IconButton
                aria-label={copy.dismiss}
                color="neutral"
                size="sm"
                sx={{ minWidth: 28, minHeight: 28, flexShrink: 0 }}
                title={copy.dismiss}
                variant="plain"
                onClick={() => {
                    dismissBodyNudge(userId, taskId);
                    setOpened({ taskId, placed: false });
                }}
            >
                <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
        </Box>
    );
};
