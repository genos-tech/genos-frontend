import { Box } from "@mui/joy";

import { useUrlLinkModal } from "../../../hooks/common/UrlLinkModalContext";
import { useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { focusRing, g } from "../../../theme/tokens";
import { MilestoneFlag, TaskIdText, TaskTitle } from "../components/card";
import { StatusLabel } from "../components/meta/StatusLabel";
import { useSimilarTask } from "./useSimilarTask";

type SimilarTaskHintProps = {
    title: string;
    projectId: number | undefined;
    parentTaskId: number | null | undefined;
    milestoneId: number | null | undefined;
};

/** The form is narrow (a phone, a side pane): the other title gets a row of its own. */
const NARROW = "@container (max-width: 520px)";

/**
 * One quiet line under the title of a new task: a very similar one exists (MIP-4098). It opens that
 * task in a dialog over the form, which keeps what is typed, and never stops anybody from creating.
 * Its place is there from the start, so nothing below jumps when it comes or goes.
 */
export const SimilarTaskHint = (props: SimilarTaskHintProps) => {
    const { t } = useTranslation(withTasks);
    const urlLinkModal = useUrlLinkModal();
    const task = useSimilarTask(props);
    const copy = t.tasks.createForm.similar;

    return (
        <Box
            data-testid="similar-task-hint"
            // Always there, so a screen reader hears the line when it comes, without losing its place.
            role="status"
            sx={{ containerType: "inline-size", width: "100%" }}
        >
            <Box sx={{ minHeight: 36, [NARROW]: { minHeight: 52 } }}>
                {task && (
                    <Box
                        component="button"
                        type="button"
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            columnGap: 1,
                            // The words start under the title's; the hover reaches past them.
                            width: "calc(100% + 16px)",
                            mx: -1,
                            px: 1,
                            minHeight: "inherit",
                            font: "inherit",
                            fontSize: "sm",
                            textAlign: "start",
                            color: g.text.secondary,
                            background: "transparent",
                            border: 0,
                            borderRadius: g.radius.sm,
                            cursor: "pointer",
                            "&:hover": { background: g.hover },
                            "&:focus-visible": { ...focusRing, outlineOffset: "-2px" },
                            [NARROW]: { flexWrap: "wrap", alignContent: "center" },
                        }}
                        onClick={() =>
                            urlLinkModal?.openModalByHref(
                                `/workspace/tasks/project/${props.projectId}/task/${task.taskId}`
                            )
                        }
                    >
                        <Box component="span" sx={{ flexShrink: 0 }}>
                            {copy.looksLike}
                        </Box>
                        <TaskIdText copyable={false} text={task.displayId} />
                        {task.isMilestone && <MilestoneFlag />}
                        <Box
                            component="span"
                            sx={{
                                display: "flex",
                                minWidth: 0,
                                [NARROW]: { order: 1, flexBasis: "100%" },
                            }}
                        >
                            <TaskTitle>{task.title}</TaskTitle>
                        </Box>
                        <Box
                            component="span"
                            sx={{ display: "flex", flexShrink: 0, maxWidth: 140 }}
                        >
                            <StatusLabel
                                customStatusId={task.customStatusId}
                                projectId={props.projectId}
                                status={task.status}
                            />
                        </Box>
                        <Box
                            component="span"
                            sx={{
                                flexShrink: 0,
                                marginInlineStart: "auto",
                                color: g.accent.text,
                                fontWeight: 500,
                            }}
                        >
                            {copy.open}
                        </Box>
                    </Box>
                )}
            </Box>
        </Box>
    );
};
