/** What the boxes and arrows of a status flow say, in the reader's language (MIP-2623). */
import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { textScale } from "../../../theme/tokens";
import type { RuleTarget } from "../automation/types";
import { statusRowName } from "../utils/projectStatus";
import { actionTitle } from "../utils/quickActions";
import {
    edgeNeedsFix,
    edgeWarned,
    type FlowItem,
    type StatusFlow,
    type StatusFlowEdge,
    type StatusFlowNode,
} from "./buildStatusFlow";
import { MAX_LABEL_WIDTH } from "./layoutStatusFlow";

export type FlowText = ReturnType<typeof useFlowText>;

/** Roughly how wide 12px text is drawn: a CJK or Devanagari character takes about two. It grows
 *  with the browser's text size, as the label does. */
const textWidth = (text: string): number =>
    textScale() *
    [...text].reduce((sum, c) => sum + ((c.codePointAt(0) ?? 0) > 0x08ff ? 12 : 7), 0);

export const useFlowText = (flow: StatusFlow, target: RuleTarget) => {
    const { t } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;

    const nodeName = (node: StatusFlowNode | undefined): string => {
        switch (node?.kind) {
            case "status":
                return statusRowName(node.row, t.tasks);
            case "newTask":
                return target === "milestone" ? words.newMilestone : words.newTask;
            case "anyStatus":
                return words.anyStatus;
            case "external":
                return node.gone ? words.deletedProject : (node.name ?? words.anotherProject);
            case "incoming":
                return node.projectId != null
                    ? fmt(words.arrivesFrom, { project: node.name ?? "" })
                    : fmt(words.arrivesFromMany, { n: node.others.length });
            default:
                return "";
        }
    };

    /** The project a box of arriving rules is named after (the small line above it says
     *  "Arrives from"). */
    const arrivesWho = (node: StatusFlowNode & { kind: "incoming" }): string =>
        node.projectId != null
            ? (node.name ?? "")
            : fmt(words.otherProjects, { n: node.others.length });

    const byId = new Map(flow.nodes.map((n) => [n.id, n]));
    const nameOf = (id: string) => nodeName(byId.get(id));

    const itemTitle = (item: FlowItem): string =>
        item.kind === "action"
            ? actionTitle(item.action, target, t.tasks.preview)
            : item.rule.name;

    /** The parts of an arrow's label: its first title, how many more, how many conditions. */
    const labelParts = (edge: StatusFlowEdge) => {
        const first = edge.items[0];
        const conditions = first.kind === "rule" ? first.rule.conditions.length : 0;
        const extra = [
            edge.items.length > 1 ? `+${edge.items.length - 1}` : "",
            conditions ? fmt(words.moreIf, { n: conditions }) : "",
        ]
            .filter(Boolean)
            .join(" ");
        return {
            title: itemTitle(first),
            extra,
            warned: edgeWarned(edge),
            needsFix: edgeNeedsFix(edge),
        };
    };

    const labelOf = (edge: StatusFlowEdge) => {
        const { title, extra, warned, needsFix } = labelParts(edge);
        const width =
            22 +
            textWidth(title) +
            (extra ? textWidth(extra) + 4 : 0) +
            (edge.kind === "rule" ? 15 : 0) +
            (warned ? 16 : 0) +
            (needsFix ? textWidth(words.needsFix) + 4 : 0);
        return {
            // What makes two arrows say the same thing, and so share one line.
            text: `${title}|${extra}|${warned}|${needsFix}`,
            width: Math.ceil(Math.min(MAX_LABEL_WIDTH, width)),
        };
    };

    /** The arrow's accessible name: what it is, and where it goes. */
    const arrowName = (edge: StatusFlowEdge): string => {
        const { title, extra, warned, needsFix } = labelParts(edge);
        return [
            fmt(words.arrowName, {
                kind: edge.kind === "rule" ? words.kindRule : words.kindAction,
                title: extra ? `${title} ${extra}` : title,
                from: nameOf(edge.source),
                to: nameOf(edge.target),
            }),
            needsFix ? words.needsFix : "",
            warned ? words.warning : "",
        ]
            .filter(Boolean)
            .join(". ");
    };

    return { nodeName, arrivesWho, nameOf, itemTitle, labelParts, labelOf, arrowName };
};
