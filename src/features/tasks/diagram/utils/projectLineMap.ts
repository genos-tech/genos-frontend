// The Line map one level up (MIP-3138, drawings in MIP-3135): the open milestones of a project
// that wait on each other, each on its due date. Pure: reads `projectStandings`, draws nothing.
//
// A line runs forward in time only: a link whose blocker is due on the same day or later is not
// part of a line, it is drawn as a curve between rows. So two stops of a line never cover each
// other, and a loop of milestones cannot confuse the layout.

import { compareText } from "../../../../i18n/collate";
import { layoutLineMap, type LineMap } from "./layoutLineMap";
import type { MilestoneRow } from "./milestoneVerdict";

export type ProjectLink = {
    /** The blocker's backing task. */
    from: number;
    /** The milestone that waits. */
    to: number;
    /** The one that waits is due before the one it waits on. */
    early: boolean;
};

export type ProjectLineMap = {
    /** Linked and dated: on the map. By date, then by the order of `rows`. */
    onMap: MilestoneRow[];
    /** Linked, but with no due date and no sprint end: listed, they cannot be placed. */
    noDate: MilestoneRow[];
    /** Neither waiting on another open milestone nor holding one up. */
    unlinked: MilestoneRow[];
    /** How many open milestones wait on, or hold up, another one. */
    linked: number;
    /** Every link between two milestones on the map. */
    links: ProjectLink[];
    /** Links where the date of the one that waits is the earlier of the two. */
    early: ProjectLink[];
    map: LineMap;
};

const dayNumber = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

const byDate = (a: MilestoneRow, b: MilestoneRow): number =>
    compareText(a.due ?? "9999", b.due ?? "9999");

export const projectLineMap = (rows: readonly MilestoneRow[]): ProjectLineMap => {
    const blockers = new Set(rows.flatMap((r) => r.waitsOnIds));
    const isLinked = (r: MilestoneRow) => r.waitsOnIds.length > 0 || blockers.has(r.taskId);
    // `sort` keeps the order of `rows` for equal dates.
    const linkedRows = rows.filter(isLinked).sort(byDate);
    const onMap = linkedRows.filter((r) => r.due != null);
    const dueOf = new Map(onMap.map((r) => [r.taskId, r.due as string]));

    const links: ProjectLink[] = [];
    for (const r of onMap) {
        for (const from of r.waitsOnIds) {
            const due = dueOf.get(from);
            if (due != null) links.push({ from, to: r.taskId, early: (r.due as string) < due });
        }
    }

    const map = layoutLineMap(
        {
            tasks: onMap.map((r) => {
                const due = r.due as string;
                return {
                    taskId: r.taskId,
                    // A start a person set is part of its span, so rows do not overlap it.
                    start: r.savedStart && r.savedStart < due ? r.savedStart : due,
                    end: due,
                    latestEnd: due,
                    // The tightest chain goes on the top row.
                    spareDays: r.finish != null ? dayNumber(due) - dayNumber(r.finish) : null,
                    waitingOn: r.waitsOnIds.filter((id) => (dueOf.get(id) ?? "9999") < due),
                };
            }),
        },
        { maxLines: Number.MAX_SAFE_INTEGER }
    );

    return {
        onMap,
        noDate: linkedRows.filter((r) => r.due == null),
        unlinked: rows.filter((r) => !isLinked(r)).sort(byDate),
        linked: linkedRows.length,
        links,
        early: links.filter((l) => l.early),
        map,
    };
};
