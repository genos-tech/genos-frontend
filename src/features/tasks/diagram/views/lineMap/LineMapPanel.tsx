import { useState } from "react";
import { Box, Button, Typography } from "@mui/joy";

import { AppTooltip } from "../../../../../components/ui/AppTooltip";
import { Clickable } from "../../../../../components/ui/Clickable";
import { g, type } from "../../../../../theme/tokens";
import { AssigneeAvatar } from "../../../components/card/parts";
import { NodeDateEditor } from "../../components/nodeParts";
import { useDiagramZIndex } from "../../diagramZIndex";
import type { EditableFields } from "../../types";
import type { TargetSource } from "../../utils/computeSchedule";
import { ViewHint } from "../ViewHint";
import { useLineMapText, type TaskInfo } from "./lineMapModel";

type Props = {
    task: TaskInfo;
    /** Says where an outside task is: outside the milestone, or outside the graph. */
    isMilestone: boolean;
    info: Map<number, TaskInfo>;
    /** What spare days are counted back from, for their explanation. */
    targetSource: TargetSource;
    onPick: (taskId: number) => void;
    onClear: () => void;
    onOpenTask: (taskId: number) => void;
    onChange: (taskId: number, patch: EditableFields) => Promise<boolean>;
};

const Row = ({
    label,
    tip,
    children,
}: {
    label: string;
    /** What the label means, for the ones that are new here. */
    tip?: string;
    children: React.ReactNode;
}) => (
    <Box sx={{ display: "contents" }}>
        <Typography component="dt" level="body-xs" sx={{ color: g.text.secondary }}>
            {tip ? (
                <ViewHint hint={tip} underline>
                    {label}
                </ViewHint>
            ) : (
                label
            )}
        </Typography>
        <Typography
            component="dd"
            level="body-sm"
            sx={{ m: 0, minWidth: 0, color: g.text.primary }}
        >
            {children}
        </Typography>
    </Box>
);

/**
 * The side panel of a picked stop: person, date, how far it can slip, what it waits on and what
 * it holds up, with Open task, Start and Set date. It is under the map on a phone.
 */
export const LineMapPanel = ({
    task,
    info,
    isMilestone,
    targetSource,
    onPick,
    onClear,
    onOpenTask,
    onChange,
}: Props) => {
    const { text, dateOf, spareText, dateTip, spareTip } = useLineMapText();
    const [dateOpen, setDateOpen] = useState(false);
    const zIndex = useDiagramZIndex() + 1;
    const s = task.scheduled;
    const down = [...info.values()].filter((o) => o.scheduled.waitingOn.includes(task.taskId));
    // As in Runway: no Start while it still waits on another task.
    const canStart = task.status.toLowerCase() === "open" && s.group === "now";
    const inProgress = task.status.toLowerCase() === "wip";
    const list = (items: TaskInfo[], outside: TaskInfo["outsideWaits"]) =>
        items.length === 0 && outside.length === 0 ? (
            <Box component="span" sx={{ ...type("body-sm"), color: g.text.tertiary }}>
                {text.nothing}
            </Box>
        ) : (
            <Box component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
                {items.map((o) => (
                    <li key={o.taskId}>
                        <Clickable
                            as="span"
                            sx={{
                                ...type("body-sm"),
                                color: g.accent.text,
                                textAlign: "start",
                                py: 0.25,
                                display: "block",
                                minHeight: 28,
                            }}
                            onActivate={() => onPick(o.taskId)}
                        >
                            {o.displayId} {o.title}
                        </Clickable>
                    </li>
                ))}
                {outside.map((o) => (
                    <li key={o.taskId}>
                        <Clickable
                            as="span"
                            sx={{
                                ...type("body-sm"),
                                color: g.accent.text,
                                textAlign: "start",
                                py: 0.25,
                                display: "block",
                                minHeight: 28,
                            }}
                            onActivate={() => onOpenTask(o.taskId)}
                        >
                            {o.displayId} {o.title}
                            <Box component="span" sx={{ color: g.text.secondary }}>
                                {" · "}
                                {o.from ??
                                    (isMilestone ? text.outside.milestone : text.outside.task)}
                            </Box>
                        </Clickable>
                    </li>
                ))}
            </Box>
        );
    return (
        <Box
            aria-live="polite"
            data-testid="line-map-panel"
            sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1.25, minWidth: 0 }}
        >
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                        level="body-xs"
                        sx={{ color: g.text.tertiary, fontFamily: "monospace" }}
                    >
                        {task.displayId}
                    </Typography>
                    <Typography level="title-sm" sx={{ overflowWrap: "anywhere" }}>
                        {task.title}
                    </Typography>
                </Box>
                <Button color="neutral" size="sm" variant="plain" onClick={onClear}>
                    {text.clearPick}
                </Button>
            </Box>
            <Box
                component="dl"
                sx={{
                    m: 0,
                    display: "grid",
                    gridTemplateColumns: "minmax(70px, auto) 1fr",
                    gap: 0.75,
                    columnGap: 1.5,
                }}
            >
                <Row label={text.person}>
                    {task.assigneeId ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                            <AssigneeAvatar
                                name={task.assigneeName}
                                size="xs"
                                userId={task.assigneeId}
                            />
                            <span>{task.assigneeName}</span>
                        </Box>
                    ) : (
                        text.unassigned
                    )}
                </Row>
                <Row label={text.finishes}>
                    <ViewHint
                        hint={dateTip(task)}
                        sx={{ color: s.late ? g.danger.text : undefined }}
                        underline
                    >
                        {dateOf(task)}
                        {s.late ? ` · ${text.late}` : ""}
                    </ViewHint>
                </Row>
                {!task.done && (
                    <Row label={text.canSlip} tip={spareTip(targetSource, s.spareDays)}>
                        {spareText(s.spareDays) || text.nothing}
                    </Row>
                )}
                <Row label={text.waitsOn} tip={text.tips.waitsOn}>
                    {list(
                        s.waitingOn.map((id) => info.get(id)).filter((o): o is TaskInfo => !!o),
                        task.outsideWaits
                    )}
                </Row>
                <Row label={text.holdsUp} tip={text.tips.unlocks}>
                    {list(down, task.outsideHolds)}
                </Row>
            </Box>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                <Button
                    color="neutral"
                    size="sm"
                    variant="outlined"
                    onClick={() => onOpenTask(task.taskId)}
                >
                    {text.openTask}
                </Button>
                {canStart && (
                    <AppTooltip maxWidth={300} title={text.tips.start} describeChild>
                        <Button
                            size="sm"
                            variant="solid"
                            onClick={() => void onChange(task.taskId, { status: "WIP" })}
                        >
                            {text.start}
                        </Button>
                    </AppTooltip>
                )}
                {inProgress && (
                    <Typography
                        level="body-sm"
                        sx={{ alignSelf: "center", color: g.text.secondary }}
                    >
                        {text.inProgress}
                    </Typography>
                )}
                {!task.done && (
                    <Button
                        color="neutral"
                        size="sm"
                        variant="outlined"
                        onClick={() => setDateOpen(true)}
                    >
                        {text.setDate}
                    </Button>
                )}
            </Box>
            {dateOpen && (
                <NodeDateEditor
                    dueDate={task.dueDate}
                    startDate={task.startDate}
                    zIndex={zIndex}
                    onClose={() => setDateOpen(false)}
                    onSave={(patch) => {
                        void onChange(task.taskId, patch);
                        setDateOpen(false);
                    }}
                />
            )}
        </Box>
    );
};
