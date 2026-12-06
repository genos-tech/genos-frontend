/**
 * The status flow of a project (MIP-2623): its statuses as boxes, and as arrows only the moves
 * the project defined, its quick actions and its automation rules. Pure: the picture, the list
 * view and the cards are all read from what this returns.
 *
 * What the engine does is mirrored here (genos-api `automation_engine` / `automation_rules`):
 * rules are tried in order and only the first match acts, and the engine's own writes set off
 * no rule.
 */
import type { ProjectStatusAction, ProjectStatusDef } from "../../../types/tasks";
import type { AutomationRule, IncomingRule, RuleTarget } from "../automation/types";
import {
    isFinishedStatus,
    STATUS_BLOCKED,
    STATUS_DELETED,
    STATUS_OPEN,
    STATUS_PENDING,
} from "../meta/taskStatuses";
import {
    BUILTIN_STATUSES,
    builtinName,
    IN_REVIEW_KEY,
    resolveStatusRow,
    sortStatuses,
} from "../utils/projectStatus";
import { actionRow } from "../utils/quickActions";

/** Where a box sits: the diagram's columns, left to right (top to bottom on a phone). */
export type FlowColumn = "arrives" | "notStarted" | "inProgress" | "finished" | "elsewhere";

/** More source projects than this share one "N other projects" box. */
export const MAX_INCOMING_BOXES = 6;

export type StatusFlowNode = {
    id: string;
    column: FlowColumn;
    /** Blocked and Pending, drawn together as "Waiting". */
    waiting: boolean;
    /** No arrow starts or ends here: a gap in the flow. */
    isolated: boolean;
} & (
    | { kind: "status"; row: ProjectStatusDef }
    /** Start points that are not statuses. */
    | { kind: "newTask" }
    | { kind: "anyStatus" }
    /** Where a rule that moves the item to another project ends. */
    | {
          kind: "external";
          /** Null when the destination is not named: hidden from the reader, or deleted. */
          projectId: number | null;
          name: string | null;
          gone: boolean;
          /** The status the item gets there; null when the rule sets none. */
          status: { category: string; customStatusId: number | null } | null;
      }
    /** Where rules of other projects start: one box per source project (MIP-2703). */
    | {
          kind: "incoming";
          /** Null in the box that gathers the sources beyond `MAX_INCOMING_BOXES`. */
          projectId: number | null;
          name: string | null;
          /** The projects that box stands for, when it gathers several. */
          others: { projectId: number; name: string }[];
      }
);

export type FlowWarning =
    /** An earlier rule with this trigger and no conditions always acts first. */
    | { kind: "neverRuns"; byRuleId: number }
    /** Another rule makes this rule's trigger happen, and that does not set this one off. */
    | { kind: "noChain"; afterRuleIds: number[] };

export type FlowRuleItem = {
    kind: "rule";
    rule: AutomationRule;
    warnings: FlowWarning[];
    /** Its place among the rules tried for the same change. */
    order: { index: number; total: number };
    /** A person turned it off. */
    off: boolean;
    /** The engine turned it off. */
    needsFix: boolean;
    /** A trigger on a whole category ("any Open status"), drawn from its default status. */
    anyOfCategory: string | null;
};

export type FlowActionItem = {
    kind: "action";
    action: ProjectStatusAction;
    off: boolean;
    /** One of its statuses is turned off, so the button is not shown. */
    statusOff: boolean;
};

/** A rule of another project that moves items here. Its order and warnings are the source
 *  project's business, so it carries none. */
export type FlowIncomingItem = {
    kind: "incoming";
    rule: IncomingRule;
    off: boolean;
};

export type FlowItem = FlowRuleItem | FlowActionItem | FlowIncomingItem;

export type StatusFlowEdge = {
    id: string;
    source: string;
    target: string;
    /** The arrows of other projects' rules are rules too: dashed, in the rule colour. */
    kind: "rule" | "action";
    /** The rules or actions between the same two boxes, in the order they are tried. */
    items: FlowItem[];
};

export type StatusFlow = {
    nodes: StatusFlowNode[];
    edges: StatusFlowEdge[];
    /** Rules of this view that change no status and move nothing: not drawn. */
    rulesWithoutMove: AutomationRule[];
    /** Rules that set the status they start from: listed in that status's card, not drawn. */
    selfRules: { nodeId: string; item: FlowRuleItem }[];
    /** Rules of other projects that move items here and set no status: the item keeps its
     *  status, so there is no box to draw an arrow to. */
    incomingWithoutStatus: IncomingRule[];
};

export type StatusFlowInput = {
    /** The project's statuses; empty in a project that never set them up. */
    statuses: readonly ProjectStatusDef[];
    rules: readonly AutomationRule[];
    /** Rules of other projects that move items into this one; absent where not loaded. */
    incoming?: readonly IncomingRule[];
    actions: readonly ProjectStatusAction[];
    target: RuleTarget;
    /** Also draw what a person turned off. */
    showOff: boolean;
};

export const NEW_TASK_ID = "start:new";
export const MORE_INCOMING_ID = "incoming:more";
export const incomingNodeId = (projectId: number): string => `incoming:${projectId}`;
export const ANY_STATUS_ID = "start:any";
export const statusNodeId = (statusId: number): string => `status:${statusId}`;

const WAITING = new Set<string>([STATUS_BLOCKED, STATUS_PENDING]);

const columnOf = (category: string): FlowColumn =>
    category === STATUS_OPEN
        ? "notStarted"
        : isFinishedStatus(category)
          ? "finished"
          : "inProgress";

/**
 * A project that never set up statuses has the built-in ones (without Ready, which only a set-up
 * project has). Their ids are negative so they never meet a stored one.
 */
export const builtinRows = (): ProjectStatusDef[] =>
    BUILTIN_STATUSES.filter((s) => s.key !== IN_REVIEW_KEY).map((s, i) => ({
        statusId: -(i + 1),
        name: builtinName(s.key),
        category: s.category,
        builtinKey: s.key,
        color: "",
        sortOrder: i,
        isDefault: true,
        isArchived: false,
        canTurnOff: false,
        canDelete: false,
    }));

const isDeletedStatus = (row: ProjectStatusDef) => row.category === STATUS_DELETED;

/** The row a category stands for: its default, else its own built-in. */
const categoryRow = (rows: readonly ProjectStatusDef[], category: string) =>
    resolveStatusRow(rows, category) ??
    rows.find((r) => r.category === category && r.builtinKey === category);

const triggerKey = (rule: AutomationRule): string => {
    const value = rule.triggerValue ?? {};
    switch (rule.triggerType) {
        case "status_changed":
            return value.custom_status_id != null
                ? `status#${value.custom_status_id}`
                : `status:${value.status ?? ""}`;
        case "tag_added":
            return `tag:${(value.tag ?? "").toLocaleLowerCase()}`;
        case "assignee_changed":
            return `assignee:${value.assignee_id ?? ""}`;
        default:
            return "created";
    }
};

/** Every change that sets off `later` also sets off `earlier`. */
const covers = (earlier: AutomationRule, later: AutomationRule): boolean => {
    if (triggerKey(earlier) === triggerKey(later)) return true;
    // "Any change of assignee" includes a change to one person.
    return (
        earlier.triggerType === "assignee_changed" &&
        later.triggerType === "assignee_changed" &&
        earlier.triggerValue?.assignee_id == null
    );
};

/** The change `first` makes is the one `next` waits for. */
const leadsTo = (first: AutomationRule, next: AutomationRule): boolean => {
    // What a move changes happens in the other project.
    if (first.movesTask) return false;
    const value = next.triggerValue ?? {};
    switch (next.triggerType) {
        case "status_changed": {
            if (!first.setStatus) return false;
            // It acts on a task already there, so nothing new is arriving.
            if (triggerKey(first) === triggerKey(next)) return false;
            if (value.custom_status_id != null) {
                return first.setCustomStatusId === value.custom_status_id;
            }
            return (
                first.setStatus === value.status &&
                // Between two statuses of one category the category does not change.
                !(
                    first.triggerType === "status_changed" &&
                    first.triggerValue?.status === value.status
                )
            );
        }
        case "tag_added":
            return (
                !!first.addTag &&
                first.addTag.toLocaleLowerCase() === (value.tag ?? "").toLocaleLowerCase()
            );
        case "assignee_changed":
            return (
                !!first.setAssigneeId &&
                (value.assignee_id == null || value.assignee_id === first.setAssigneeId)
            );
        default:
            return false;
    }
};

/** What is true of the enabled rules of one kind, in the order the engine tries them. */
const warningsOf = (
    rules: readonly AutomationRule[]
): Map<number, { warnings: FlowWarning[]; order: { index: number; total: number } }> => {
    const out = new Map<
        number,
        { warnings: FlowWarning[]; order: { index: number; total: number } }
    >();
    const on = rules.filter((r) => r.enabled);
    on.forEach((rule, at) => {
        const warnings: FlowWarning[] = [];
        const first = on.slice(0, at).find((r) => r.conditions.length === 0 && covers(r, rule));
        if (first) warnings.push({ kind: "neverRuns", byRuleId: first.ruleId });
        const after = on.filter((r) => r.ruleId !== rule.ruleId && leadsTo(r, rule));
        if (after.length) {
            warnings.push({ kind: "noChain", afterRuleIds: after.map((r) => r.ruleId) });
        }
        const same = on.filter((r) => triggerKey(r) === triggerKey(rule));
        out.set(rule.ruleId, {
            warnings,
            order: { index: same.indexOf(rule) + 1, total: same.length },
        });
    });
    return out;
};

type Source = { id: string; anyOfCategory: string | null };

export const buildStatusFlow = ({
    statuses,
    rules,
    incoming = [],
    actions,
    target,
    showOff,
}: StatusFlowInput): StatusFlow => {
    const rows = sortStatuses(
        (statuses.length ? statuses : builtinRows()).filter((r) => !isDeletedStatus(r))
    );
    const byId = new Map(rows.map((r) => [r.statusId, r]));
    const extra = new Map<string, StatusFlowNode>();
    const edges = new Map<string, StatusFlowEdge>();
    const rulesWithoutMove: AutomationRule[] = [];
    const selfRules: StatusFlow["selfRules"] = [];

    const draw = (source: string, to: string, item: FlowItem) => {
        const kind = item.kind === "action" ? "action" : "rule";
        const id = `${kind}:${source}>${to}`;
        const edge = edges.get(id);
        if (edge) edge.items.push(item);
        else edges.set(id, { id, source, target: to, kind, items: [item] });
    };

    // Quick actions are one list for tasks and milestones.
    for (const action of actions) {
        if (!action.enabled && !showOff) continue;
        // A computed default (no statuses set up) names its sides by built-in key.
        const before = actionRow(
            rows,
            statuses.length ? action.beforeStatusId : null,
            action.beforeKey
        );
        const after = actionRow(
            rows,
            statuses.length ? action.afterStatusId : null,
            action.afterKey
        );
        if (!before || !after || before.statusId === after.statusId) continue;
        draw(statusNodeId(before.statusId), statusNodeId(after.statusId), {
            kind: "action",
            action,
            off: !action.enabled,
            statusOff: before.isArchived || after.isArchived,
        });
    }

    const mine = rules
        .filter((r) => (r.appliesTo ?? "task") === target)
        .sort((a, b) => a.position - b.position || a.ruleId - b.ruleId);
    const facts = warningsOf(mine);

    const sourceOf = (rule: AutomationRule): Source | null => {
        const value = rule.triggerValue ?? {};
        const named = (id: number): Source | null =>
            byId.has(id) ? { id: statusNodeId(id), anyOfCategory: null } : null;
        if (rule.triggerType === "created") return { id: NEW_TASK_ID, anyOfCategory: null };
        if (rule.triggerType === "status_changed") {
            if (value.custom_status_id != null) return named(value.custom_status_id);
            const row = value.status ? categoryRow(rows, value.status) : undefined;
            if (!row) return null;
            // "Any Open status" only says something where there is a choice.
            const several = rows.filter((r) => r.category === row.category).length > 1;
            return {
                id: statusNodeId(row.statusId),
                anyOfCategory: several ? row.category : null,
            };
        }
        const condition = rule.conditions.find(
            (c) => c.field === "custom_status" && c.op === "is"
        );
        const from = condition ? named(Number(condition.value)) : null;
        return from ?? { id: ANY_STATUS_ID, anyOfCategory: null };
    };

    const externalNode = (rule: AutomationRule): string => {
        const destination = rule.destination;
        const gone = destination?.gone === true;
        const projectId = destination?.visible ? destination.projectId : null;
        const status = rule.setStatus
            ? { category: rule.setStatus, customStatusId: rule.setCustomStatusId }
            : null;
        const key = [
            "external",
            projectId ?? (gone ? "gone" : "hidden"),
            status?.category ?? "",
            status?.customStatusId ?? "",
        ].join(":");
        extra.set(key, {
            id: key,
            kind: "external",
            column: "elsewhere",
            waiting: false,
            isolated: false,
            projectId,
            name: projectId != null ? (destination?.name ?? null) : null,
            gone,
            status,
        });
        return key;
    };

    for (const rule of mine) {
        const needsFix = !rule.enabled && !!rule.disabledReason;
        // One the engine turned off is a thing to see: it is drawn with "needs fix".
        if (!rule.enabled && !needsFix && !showOff) continue;
        if (!rule.movesTask && !rule.setStatus) {
            rulesWithoutMove.push(rule);
            continue;
        }
        const source = sourceOf(rule);
        // Its status is gone: there is no box to draw it from.
        if (!source) continue;
        let to: string;
        if (rule.movesTask) {
            to = externalNode(rule);
        } else {
            const custom =
                rule.setCustomStatusId != null ? byId.get(rule.setCustomStatusId) : undefined;
            const row =
                rule.setCustomStatusId != null
                    ? custom
                    : categoryRow(rows, rule.setStatus as string);
            if (!row) continue;
            to = statusNodeId(row.statusId);
        }
        const fact = facts.get(rule.ruleId);
        const item: FlowRuleItem = {
            kind: "rule",
            rule,
            warnings: fact?.warnings ?? [],
            order: fact?.order ?? { index: 1, total: 1 },
            off: !rule.enabled && !needsFix,
            needsFix,
            anyOfCategory: source.anyOfCategory,
        };
        if (source.id === to) {
            selfRules.push({ nodeId: to, item });
            continue;
        }
        if (source.id === NEW_TASK_ID || source.id === ANY_STATUS_ID) {
            extra.set(source.id, {
                id: source.id,
                kind: source.id === NEW_TASK_ID ? "newTask" : "anyStatus",
                column: "notStarted",
                waiting: false,
                isolated: false,
            });
        }
        draw(source.id, to, item);
    }

    // Rules of other projects: one box per source project, an arrow to the status the item gets.
    const incomingWithoutStatus: IncomingRule[] = [];
    const arriving: { rule: IncomingRule; row: ProjectStatusDef }[] = [];
    const seenRules = new Set<number>();
    for (const rule of incoming) {
        if ((rule.appliesTo ?? "task") !== target || seenRules.has(rule.ruleId)) continue;
        seenRules.add(rule.ruleId);
        if (!rule.enabled && !showOff) continue;
        const row =
            rule.setCustomStatusId != null
                ? byId.get(rule.setCustomStatusId)
                : rule.setStatus
                  ? categoryRow(rows, rule.setStatus)
                  : undefined;
        if (row) arriving.push({ rule, row });
        else if (rule.setCustomStatusId == null && !rule.setStatus)
            incomingWithoutStatus.push(rule);
    }
    // The server sends them by source name; a box is made for the first few sources only.
    const sources = new Map<number, { projectId: number; name: string }>();
    for (const { rule } of arriving) sources.set(rule.source.projectId, rule.source);
    const boxed = new Set([...sources.keys()].slice(0, MAX_INCOMING_BOXES));
    const gathered = [...sources.values()].filter((s) => !boxed.has(s.projectId));
    for (const { rule, row } of arriving) {
        const own = boxed.has(rule.source.projectId);
        const id = own ? incomingNodeId(rule.source.projectId) : MORE_INCOMING_ID;
        if (!extra.has(id)) {
            extra.set(id, {
                id,
                kind: "incoming",
                column: "arrives",
                waiting: false,
                isolated: false,
                projectId: own ? rule.source.projectId : null,
                name: own ? rule.source.name : null,
                others: own ? [] : gathered,
            });
        }
        draw(id, statusNodeId(row.statusId), { kind: "incoming", rule, off: !rule.enabled });
    }

    const touched = new Set<string>();
    const live = new Set<string>();
    for (const edge of edges.values()) {
        touched.add(edge.source);
        touched.add(edge.target);
        if (edge.items.some((i) => !i.off)) {
            live.add(edge.source);
            live.add(edge.target);
        }
    }

    const statusNodes: StatusFlowNode[] = rows
        // A status that is turned off shows only while an arrow still points at it, or when
        // what is turned off is asked for and touches it.
        .filter((r) => {
            const id = statusNodeId(r.statusId);
            if (!r.isArchived || live.has(id)) return true;
            return showOff && (touched.has(id) || selfRules.some((s) => s.nodeId === id));
        })
        .map((row) => ({
            id: statusNodeId(row.statusId),
            kind: "status",
            row,
            column: columnOf(row.category),
            waiting: WAITING.has(row.category),
            isolated: !touched.has(statusNodeId(row.statusId)),
        }));
    const present = new Set([...statusNodes.map((n) => n.id), ...extra.keys()]);
    return {
        nodes: [...statusNodes, ...extra.values()],
        edges: [...edges.values()].filter((e) => present.has(e.source) && present.has(e.target)),
        rulesWithoutMove,
        selfRules,
        incomingWithoutStatus,
    };
};

/** Whether every arrow of a bundle is turned off or cannot be pressed: drawn faded. */
export const edgeFaded = (edge: StatusFlowEdge): boolean =>
    edge.items.every((i) => (i.kind === "action" ? i.off || i.statusOff : i.off));

export const edgeNeedsFix = (edge: StatusFlowEdge): boolean =>
    edge.items.some((i) => i.kind === "rule" && i.needsFix);

export const edgeWarned = (edge: StatusFlowEdge): boolean =>
    edge.items.some((i) => i.kind === "rule" && i.warnings.length > 0);
