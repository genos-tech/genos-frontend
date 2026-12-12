// The words the parts of the project Line map share (MIP-3138).
import { fmt, useTranslation } from "../../../../../i18n";
import { withTasks } from "../../../../../i18n/sections/tasks";
import { formatMonthDay } from "../../../../../utils/calendarDate";
import type { MilestoneRow } from "../../utils/milestoneVerdict";
import type { ProjectLineMap } from "../../utils/projectLineMap";
import type { TaskInfo } from "../lineMap/lineMapModel";
import type { useStopCard } from "../lineMap/useStopCard";

export type ProjectMapModel = ProjectLineMap & { rowById: Map<number, MilestoneRow> };

export type ProjectMapShared = {
    /** The one hover card of the view. */
    card: ReturnType<typeof useStopCard>;
    words: ReturnType<typeof useProjectMapText>;
    /** Goes down to the milestone's own task graph. */
    open: (taskId: number) => void;
    /** What the `#` mention card needs. */
    cardOf: (row: MilestoneRow) => Pick<TaskInfo, "taskId" | "displayId" | "title" | "projectId">;
};

export const useProjectMapText = () => {
    const { t, locale } = useTranslation(withTasks);
    const text = t.tasks.diagram.projectLineMap;
    const runway = t.tasks.diagram.projectRunway;
    const date = (iso: string): string => formatMonthDay(iso, locale) ?? iso;
    const name = (row: MilestoneRow): string => row.displayId ?? row.title ?? String(row.taskId);
    const title = (row: MilestoneRow): string => row.title || t.tasks.milestones.untitled;
    /** "Due Dec 27", "Sprint ends Dec 27" or "No date". */
    const dueText = (row: MilestoneRow): string =>
        row.due == null
            ? runway.noDate
            : fmt(row.dueFrom === "sprint" ? runway.sprintEnds : runway.due, {
                  date: date(row.due),
              });
    /** "Waits on A · Holds up B". */
    const linkText = (row: MilestoneRow): string =>
        [
            row.waitsOn.length > 0 ? fmt(runway.waitsOn, { names: row.waitsOn.join(", ") }) : "",
            row.holdsUp.length > 0 ? fmt(runway.holdsUp, { names: row.holdsUp.join(", ") }) : "",
        ]
            .filter(Boolean)
            .join(" · ");
    /** The accessible name of a milestone on the map. */
    const stopName = (row: MilestoneRow): string =>
        [
            fmt(runway.openGraph, { title: title(row) }),
            dueText(row),
            runway.verdicts[row.verdict],
            linkText(row),
        ]
            .filter(Boolean)
            .join(", ");
    return { text, runway, date, name, title, dueText, linkText, stopName };
};
