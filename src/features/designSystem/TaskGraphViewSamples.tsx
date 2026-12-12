import { useState } from "react";
import { Box, Typography } from "@mui/joy";

import { useTranslation } from "../../i18n";
import { withTasks } from "../../i18n/sections/tasks";
import { g } from "../../theme/tokens";
import type { Schedule, ScheduledTask } from "../tasks/diagram/utils/computeSchedule";
import { ScheduleHeadlineLine } from "../tasks/diagram/views/ScheduleHeadlineLine";
import { TaskGraphViewFrame } from "../tasks/diagram/views/TaskGraphViewFrame";
import { TASK_GRAPH_VIEW_IDS, type TaskGraphViewId } from "../tasks/diagram/views/taskGraphViews";

/**
 * The task graph's view switch (MIP-3113) with placeholder bodies. The real frame, row and
 * headline, so the switch can be seen at phone width, in each language, light and dark, before
 * the first schedule view is built. The graph itself needs a loaded project, so it is not drawn.
 */

const sample = (over: Partial<ScheduledTask>): ScheduledTask => ({
    taskId: 1,
    displayId: "ONB-1",
    title: "Sample",
    assigneeId: null,
    effortDays: 1,
    start: null,
    end: null,
    estimated: false,
    late: false,
    latestEnd: null,
    spareDays: 1,
    group: "now",
    waitingOn: [],
    outsideBlockers: 0,
    ...over,
});

const schedule = (
    targetSource: Schedule["targetSource"],
    finish: string,
    target: string | null,
    tasks: ScheduledTask[]
): Schedule => ({
    tasks,
    byId: new Map(tasks.map((task) => [task.taskId, task])),
    target,
    targetSource,
    expectedFinish: finish,
    load: new Map(),
});

const SCHEDULES: { name: string; value: Schedule }[] = [
    {
        name: "on the due date",
        value: schedule("rootDue", "2026-12-18", "2026-12-18", [
            sample({ taskId: 1, spareDays: 0 }),
            sample({ taskId: 2, estimated: true }),
            sample({ taskId: 3, estimated: true }),
        ]),
    },
    {
        name: "before the due date",
        value: schedule("rootDue", "2026-12-16", "2026-12-18", [
            sample({ taskId: 1, spareDays: 2 }),
            sample({ taskId: 2, estimated: true, spareDays: 4 }),
        ]),
    },
    {
        name: "after the due date",
        value: schedule("rootDue", "2026-12-23", "2026-12-18", [
            sample({ taskId: 1, late: true, spareDays: -3 }),
            sample({ taskId: 2, spareDays: 0 }),
            sample({ taskId: 3, estimated: true, spareDays: -1 }),
        ]),
    },
    { name: "sprint end", value: schedule("sprintEnd", "2026-12-21", "2026-12-25", [sample({})]) },
];

export const TaskGraphViewSamples = () => {
    const { t } = useTranslation(withTasks);
    const [active, setActive] = useState<TaskGraphViewId>("graph");
    const [defaultView, setDefaultView] = useState<TaskGraphViewId>("graph");
    const [which, setWhich] = useState(0);
    const views = TASK_GRAPH_VIEW_IDS.map((id) => ({ id, label: t.tasks.diagram.views[id] }));

    return (
        <Box sx={{ display: "grid", gap: 1.5 }}>
            <Box
                sx={{
                    height: 220,
                    display: "flex",
                    border: `1px solid ${g.border.default}`,
                    borderRadius: g.radius.md,
                    overflow: "hidden",
                    background: g.surface.raised,
                }}
            >
                <TaskGraphViewFrame
                    active={active}
                    defaultView={defaultView}
                    headline={<ScheduleHeadlineLine schedule={SCHEDULES[which].value} />}
                    views={views}
                    onSelect={setActive}
                    onSetDefault={setDefaultView}
                >
                    <Box sx={{ p: 2.5 }}>
                        <Typography level="body-sm" sx={{ color: g.text.secondary }}>
                            {active}
                        </Typography>
                    </Box>
                </TaskGraphViewFrame>
            </Box>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {SCHEDULES.map((s, i) => (
                    <Box
                        key={s.name}
                        aria-pressed={i === which}
                        component="button"
                        sx={{
                            all: "unset",
                            cursor: "pointer",
                            px: 1,
                            py: 0.25,
                            borderRadius: g.radius.sm,
                            border: `1px solid ${i === which ? g.accent.text : g.border.default}`,
                            fontSize: 12,
                            color: g.text.secondary,
                        }}
                        onClick={() => setWhich(i)}
                    >
                        {s.name}
                    </Box>
                ))}
            </Box>
        </Box>
    );
};
