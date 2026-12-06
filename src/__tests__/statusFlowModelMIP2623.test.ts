/**
 * The status flow of a project (MIP-2623): which boxes and arrows it has, what it warns about,
 * and that the layout is stable and never draws a box on a box.
 */
import { describe, expect, it } from "vitest";

import type { AutomationRule, IncomingRule } from "../features/tasks/automation/types";
import {
    ANY_STATUS_ID,
    buildStatusFlow,
    edgeFaded,
    incomingNodeId,
    MORE_INCOMING_ID,
    NEW_TASK_ID,
    statusNodeId,
    type FlowRuleItem,
    type StatusFlow,
} from "../features/tasks/flow/buildStatusFlow";
import { layoutStatusFlow, type Box } from "../features/tasks/flow/layoutStatusFlow";
import type { ProjectStatusAction, ProjectStatusDef } from "../types/tasks";

const status = (
    statusId: number,
    name: string,
    category: string,
    extra: Partial<ProjectStatusDef> = {}
): ProjectStatusDef => ({
    statusId,
    name,
    category,
    builtinKey: null,
    color: "",
    sortOrder: statusId,
    isDefault: false,
    isArchived: false,
    canTurnOff: true,
    canDelete: true,
    ...extra,
});

const OPEN = 1;
const READY = 2;
const WIP = 3;
const QA = 4;
const BLOCKED = 5;
const PENDING = 6;
const CLOSED = 7;
const REJECTED = 8;

const ROWS: ProjectStatusDef[] = [
    status(OPEN, "Open", "Open", { builtinKey: "Open", isDefault: true }),
    status(READY, "Ready", "Open", { builtinKey: "In Review" }),
    status(WIP, "WIP", "WIP", { builtinKey: "WIP", isDefault: true }),
    status(QA, "QA", "WIP"),
    status(BLOCKED, "Blocked", "Blocked", { builtinKey: "Blocked", isDefault: true }),
    status(PENDING, "Pending", "Pending", { builtinKey: "Pending", isDefault: true }),
    status(CLOSED, "Closed", "Closed", { builtinKey: "Closed", isDefault: true }),
    status(REJECTED, "Rejected", "Rejected", { builtinKey: "Rejected", isDefault: true }),
];

let nextAction = 0;
const action = (
    before: number,
    after: number,
    extra: Partial<ProjectStatusAction> = {}
): ProjectStatusAction => ({
    actionId: (nextAction += 1),
    beforeStatusId: before,
    afterStatusId: after,
    beforeKey: null,
    afterKey: null,
    title: null,
    defaultKey: null,
    enabled: true,
    ...extra,
});

const DEFAULT_ACTIONS = [
    action(OPEN, WIP),
    action(READY, WIP),
    action(OPEN, READY),
    action(WIP, CLOSED),
    action(BLOCKED, WIP),
    action(PENDING, WIP),
    action(CLOSED, OPEN),
    action(REJECTED, OPEN),
];

let nextRule = 0;
const rule = (extra: Partial<AutomationRule> = {}): AutomationRule => {
    nextRule += 1;
    return {
        ruleId: nextRule,
        name: `Rule ${nextRule}`,
        position: nextRule,
        enabled: true,
        disabledReason: "",
        triggerType: "status_changed",
        triggerValue: { status: "WIP" },
        conditions: [],
        movesTask: false,
        appliesTo: "task",
        destination: null,
        setStatus: "WIP",
        setCustomStatusId: QA,
        setAssigneeId: null,
        addTag: null,
        ownerId: "u1",
        ...extra,
    };
};

const flowOf = (
    rules: AutomationRule[] = [],
    actions: ProjectStatusAction[] = [],
    extra: Partial<Parameters<typeof buildStatusFlow>[0]> = {}
) =>
    buildStatusFlow({
        statuses: ROWS,
        rules,
        actions,
        target: "task",
        showOff: false,
        ...extra,
    });

const arrows = (flow: StatusFlow) => flow.edges.map((e) => `${e.kind} ${e.source}>${e.target}`);
const ruleItem = (flow: StatusFlow, ruleId: number): FlowRuleItem =>
    flow.edges
        .flatMap((e) => e.items)
        .find((i): i is FlowRuleItem => i.kind === "rule" && i.rule.ruleId === ruleId)!;
const s = statusNodeId;

describe("buildStatusFlow: boxes", () => {
    it("has one box per status, in its category's column, with Blocked and Pending waiting", () => {
        const flow = flowOf([], DEFAULT_ACTIONS);
        expect(flow.nodes.map((n) => [n.id, n.column, n.waiting])).toEqual([
            [s(OPEN), "notStarted", false],
            [s(READY), "notStarted", false],
            [s(WIP), "inProgress", false],
            [s(QA), "inProgress", false],
            [s(BLOCKED), "inProgress", true],
            [s(PENDING), "inProgress", true],
            [s(CLOSED), "finished", false],
            [s(REJECTED), "finished", false],
        ]);
    });

    it("marks a status no arrow touches", () => {
        const flow = flowOf([], DEFAULT_ACTIONS);
        expect(flow.nodes.filter((n) => n.isolated).map((n) => n.id)).toEqual([s(QA)]);
    });

    it("never draws Deleted", () => {
        const flow = flowOf([], [], { statuses: [...ROWS, status(9, "Deleted", "Deleted")] });
        expect(flow.nodes.map((n) => n.id)).not.toContain(s(9));
    });

    it("shows a turned-off status only while something enabled points at it", () => {
        const rows = ROWS.map((r) => (r.statusId === QA ? { ...r, isArchived: true } : r));
        expect(flowOf([], [], { statuses: rows }).nodes.map((n) => n.id)).not.toContain(s(QA));

        const flow = flowOf([], [action(QA, CLOSED)], { statuses: rows });
        expect(flow.nodes.map((n) => n.id)).toContain(s(QA));
        // The button of a turned-off status is not shown in the app.
        expect(edgeFaded(flow.edges[0])).toBe(true);
    });

    it("keeps the box of a turned-off status for what is off, when that is shown", () => {
        const rows = ROWS.map((r) => (r.statusId === QA ? { ...r, isArchived: true } : r));
        const off = [action(QA, CLOSED, { enabled: false })];
        expect(flowOf([], off, { statuses: rows }).edges).toEqual([]);
        const shown = flowOf([], off, { statuses: rows, showOff: true });
        expect(shown.edges).toHaveLength(1);
        expect(shown.nodes.map((n) => n.id)).toContain(s(QA));
    });

    it("draws the built-in statuses and the computed defaults of a project with none", () => {
        const computed = action(0, 0, {
            actionId: null,
            beforeStatusId: null,
            afterStatusId: null,
            beforeKey: "Open",
            afterKey: "WIP",
            defaultKey: "start",
        });
        const flow = flowOf([], [computed], { statuses: [] });
        expect(flow.nodes).toHaveLength(6);
        expect(flow.edges).toHaveLength(1);
        expect(flow.edges[0].source).not.toBe(flow.edges[0].target);
    });
});

describe("buildStatusFlow: quick actions", () => {
    it("draws each action from its before status to its after status", () => {
        expect(arrows(flowOf([], [action(OPEN, WIP)]))).toEqual([`action ${s(OPEN)}>${s(WIP)}`]);
    });

    it("hides a turned-off action unless asked for, then fades it", () => {
        const off = [action(OPEN, WIP, { enabled: false })];
        expect(flowOf([], off).edges).toEqual([]);
        const shown = flowOf([], off, { showOff: true });
        expect(shown.edges).toHaveLength(1);
        expect(edgeFaded(shown.edges[0])).toBe(true);
    });

    it("skips an action whose status is gone", () => {
        expect(flowOf([], [action(99, WIP)]).edges).toEqual([]);
    });
});

describe("buildStatusFlow: rules", () => {
    it("starts a category trigger at the category's default status and says 'any'", () => {
        const flow = flowOf([rule()]);
        expect(arrows(flow)).toEqual([`rule ${s(WIP)}>${s(QA)}`]);
        expect(
            ruleItem(flow, flow.edges[0].items[0].kind === "rule" ? nextRule : 0)
        ).toMatchObject({
            anyOfCategory: "WIP",
        });
    });

    it("starts a custom status trigger at that status", () => {
        const r = rule({
            triggerValue: { custom_status_id: QA },
            setStatus: "Closed",
            setCustomStatusId: null,
        });
        const flow = flowOf([r]);
        expect(arrows(flow)).toEqual([`rule ${s(QA)}>${s(CLOSED)}`]);
        expect(ruleItem(flow, r.ruleId).anyOfCategory).toBeNull();
    });

    it("starts 'created' at New task and tag or assignee triggers at Any status", () => {
        const flow = flowOf([
            rule({ triggerType: "created", triggerValue: {} }),
            rule({ triggerType: "tag_added", triggerValue: { tag: "x" } }),
            rule({ triggerType: "assignee_changed", triggerValue: {} }),
        ]);
        expect(arrows(flow)).toEqual([
            `rule ${NEW_TASK_ID}>${s(QA)}`,
            `rule ${ANY_STATUS_ID}>${s(QA)}`,
        ]);
        expect(flow.edges[1].items).toHaveLength(2);
        expect(flow.nodes.map((n) => n.kind)).toContain("newTask");
        expect(flow.nodes.map((n) => n.kind)).toContain("anyStatus");
    });

    it("starts a tag trigger at the status its condition names", () => {
        const flow = flowOf([
            rule({
                triggerType: "tag_added",
                triggerValue: { tag: "review" },
                conditions: [{ field: "custom_status", op: "is", value: WIP }],
            }),
        ]);
        expect(arrows(flow)).toEqual([`rule ${s(WIP)}>${s(QA)}`]);
    });

    it("ends a move on a box for the other project", () => {
        const move = (visible: boolean, gone = false) =>
            rule({
                movesTask: true,
                triggerValue: { status: "Closed" },
                setStatus: "Open",
                setCustomStatusId: null,
                destination: {
                    projectId: visible ? 7 : null,
                    name: visible ? "Support" : null,
                    visible,
                    gone,
                },
            });
        const box = (r: AutomationRule) => flowOf([r]).nodes.find((n) => n.kind === "external")!;
        expect(box(move(true))).toMatchObject({ name: "Support", projectId: 7, gone: false });
        expect(box(move(false))).toMatchObject({ name: null, projectId: null, gone: false });
        expect(box(move(false, true))).toMatchObject({ projectId: null, gone: true });
    });

    it("counts a rule that only assigns or tags, without drawing it", () => {
        const flow = flowOf([rule({ setStatus: null, setCustomStatusId: null, addTag: "x" })]);
        expect(flow.edges).toEqual([]);
        expect(flow.rulesWithoutMove).toHaveLength(1);
    });

    it("lists a rule that sets the status it starts from, without a loop", () => {
        const flow = flowOf([
            rule({ triggerValue: { custom_status_id: QA }, setCustomStatusId: QA }),
        ]);
        expect(flow.edges).toEqual([]);
        expect(flow.selfRules.map((x) => x.nodeId)).toEqual([s(QA)]);
    });

    it("keeps task and milestone rules apart", () => {
        const rules = [rule(), rule({ appliesTo: "milestone" })];
        expect(flowOf(rules).edges[0].items).toHaveLength(1);
        expect(flowOf(rules, [], { target: "milestone" }).edges[0].items).toHaveLength(1);
    });

    it("hides a rule a person turned off, and shows one the engine turned off", () => {
        const off = rule({ enabled: false });
        const broken = rule({ enabled: false, disabledReason: "destination" });
        const flow = flowOf([off, broken]);
        expect(flow.edges[0].items).toHaveLength(1);
        expect(ruleItem(flow, broken.ruleId)).toMatchObject({ needsFix: true, off: false });
        expect(flowOf([off, broken], [], { showOff: true }).edges[0].items).toHaveLength(2);
    });

    it("keeps a rule and an action between the same statuses as two arrows", () => {
        const flow = flowOf([rule()], [action(WIP, QA)]);
        expect(flow.edges.map((e) => e.kind)).toEqual(["action", "rule"]);
    });
});

describe("buildStatusFlow: warnings", () => {
    const warningsOf = (rules: AutomationRule[], of: AutomationRule) =>
        ruleItem(flowOf(rules), of.ruleId).warnings;

    it("says a rule never runs below one with the same trigger and no conditions", () => {
        const first = rule();
        const second = rule({ setCustomStatusId: null, setStatus: "Closed" });
        expect(warningsOf([first, second], second)).toEqual([
            { kind: "neverRuns", byRuleId: first.ruleId },
        ]);
        expect(ruleItem(flowOf([first, second]), second.ruleId).order).toEqual({
            index: 2,
            total: 2,
        });
    });

    it("does not guess when the earlier rule has conditions, is off or waits for something else", () => {
        const later = rule({ setCustomStatusId: null, setStatus: "Closed" });
        for (const earlier of [
            rule({ conditions: [{ field: "priority", op: "is_set" }] }),
            rule({ enabled: false }),
            rule({ triggerValue: { status: "Open" } }),
        ]) {
            earlier.position = 0;
            expect(warningsOf([earlier, later], later).map((w) => w.kind)).not.toContain(
                "neverRuns"
            );
        }
    });

    it("follows the order of the rules, not of the list given", () => {
        const second = rule({ position: 2, setCustomStatusId: null, setStatus: "Closed" });
        const first = rule({ position: 1 });
        expect(warningsOf([second, first], second)).toHaveLength(1);
        expect(warningsOf([second, first], first)).toEqual([]);
    });

    it("counts 'any change of assignee' as covering a change to one person", () => {
        const any = rule({ triggerType: "assignee_changed", triggerValue: {} });
        const one = rule({
            triggerType: "assignee_changed",
            triggerValue: { assignee_id: "u2" },
        });
        expect(warningsOf([any, one], one)).toEqual([{ kind: "neverRuns", byRuleId: any.ruleId }]);
    });

    it("says rules do not chain, for status, tag and assignee", () => {
        const toQa = rule({ addTag: "done", setAssigneeId: "u9" });
        const afterStatus = rule({
            triggerValue: { custom_status_id: QA },
            setStatus: "Closed",
            setCustomStatusId: null,
        });
        const afterTag = rule({
            triggerType: "tag_added",
            triggerValue: { tag: "Done" },
            setStatus: "Closed",
            setCustomStatusId: null,
        });
        const afterAssignee = rule({
            triggerType: "assignee_changed",
            triggerValue: { assignee_id: "u9" },
            setStatus: "Pending",
            setCustomStatusId: null,
        });
        const all = [toQa, afterStatus, afterTag, afterAssignee];
        for (const next of [afterStatus, afterTag, afterAssignee]) {
            expect(warningsOf(all, next)).toEqual([
                { kind: "noChain", afterRuleIds: [toQa.ruleId] },
            ]);
        }
        expect(warningsOf(all, toQa)).toEqual([]);
    });

    it("does not chain-warn after a rule that moves the task away", () => {
        const away = rule({
            movesTask: true,
            triggerValue: { status: "Open" },
            destination: { projectId: 7, name: "S", visible: true },
        });
        const next = rule({
            triggerValue: { custom_status_id: QA },
            setStatus: "Closed",
            setCustomStatusId: null,
        });
        expect(warningsOf([away, next], next)).toEqual([]);
    });
});

const overlap = (a: Box, b: Box) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe("layoutStatusFlow", () => {
    const busy = () =>
        flowOf(
            [
                rule(),
                rule({
                    triggerType: "tag_added",
                    triggerValue: { tag: "waiting" },
                    setStatus: "Pending",
                    setCustomStatusId: null,
                }),
                rule({
                    movesTask: true,
                    triggerValue: { status: "Closed" },
                    destination: { projectId: 7, name: "Support", visible: true },
                    setStatus: "Open",
                    setCustomStatusId: null,
                }),
                rule({ triggerType: "created", triggerValue: {} }),
            ],
            [...DEFAULT_ACTIONS, action(QA, CLOSED), action(CLOSED, WIP)]
        );
    const labelOf = (edge: StatusFlow["edges"][number]) => ({
        text: edge.target === s(WIP) && edge.source !== s(OPEN) ? "Resume" : edge.id,
        width: 90,
    });

    it.each(["across", "down"] as const)("%s: no box on a box, no label on a box", (direction) => {
        const flow = busy();
        // A phone's labels are icons.
        const layout = layoutStatusFlow(flow, {
            direction,
            labelOf: (edge) =>
                direction === "down" ? { ...labelOf(edge), width: 24 } : labelOf(edge),
        });
        expect(layout.nodes).toHaveLength(flow.nodes.length);
        expect(layout.edges).toHaveLength(flow.edges.length);
        for (const [i, a] of layout.nodes.entries()) {
            for (const b of layout.nodes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
        }
        const labels = layout.edges.flatMap((e) =>
            e.label
                ? [
                      {
                          x: e.label.x - e.label.width / 2,
                          y: e.label.y - 11,
                          width: e.label.width,
                          height: 22,
                      },
                  ]
                : []
        );
        for (const [i, label] of labels.entries()) {
            for (const node of layout.nodes) expect(overlap(label, node)).toBe(false);
            for (const other of labels.slice(i + 1)) expect(overlap(label, other)).toBe(false);
        }
        for (const e of layout.edges) expect(e.path).not.toMatch(/NaN|undefined/);
        const { bounds } = layout;
        for (const n of layout.nodes) {
            expect(n.x).toBeGreaterThanOrEqual(bounds.x);
            expect(n.x + n.width).toBeLessThanOrEqual(bounds.x + bounds.width);
        }
    });

    it("is the same every time", () => {
        const flow = busy();
        const once = layoutStatusFlow(flow, { direction: "across", labelOf });
        expect(layoutStatusFlow(flow, { direction: "across", labelOf })).toEqual(once);
    });

    it("runs left to right on a desktop and top to bottom on a phone", () => {
        const flow = flowOf([], DEFAULT_ACTIONS);
        const at = (direction: "across" | "down", id: string) =>
            layoutStatusFlow(flow, { direction, labelOf }).nodes.find((n) => n.id === id)!;
        expect(at("across", s(OPEN)).x).toBeLessThan(at("across", s(WIP)).x);
        expect(at("across", s(WIP)).x).toBeLessThan(at("across", s(CLOSED)).x);
        expect(at("down", s(OPEN)).y).toBeLessThan(at("down", s(WIP)).y);
        expect(at("down", s(WIP)).y).toBeLessThan(at("down", s(CLOSED)).y);
        // Two to a row, within a phone's width.
        expect(layoutStatusFlow(flow, { direction: "down", labelOf }).bounds.width).toBeLessThan(
            400
        );
    });

    it("gives arrows into one status with the same words one label", () => {
        const flow = flowOf([], [action(BLOCKED, WIP), action(PENDING, WIP)]);
        const layout = layoutStatusFlow(flow, {
            direction: "across",
            labelOf: () => ({ text: "Resume", width: 70 }),
        });
        expect(layout.edges.filter((e) => e.label)).toHaveLength(1);
        expect(layout.edges.find((e) => e.label)!.bundle).toHaveLength(2);
    });

    it("lays out an empty flow", () => {
        const layout = layoutStatusFlow(flowOf(), { direction: "across", labelOf });
        expect(layout.edges).toEqual([]);
        expect(layout.waiting).not.toBeNull();
    });
});

let nextIncoming = 1000;
const incoming = (projectId: number, extra: Partial<IncomingRule> = {}): IncomingRule => {
    nextIncoming += 1;
    return {
        ruleId: nextIncoming,
        name: `From ${projectId} #${nextIncoming}`,
        enabled: true,
        disabledReason: "",
        appliesTo: "task",
        triggerType: "status_changed",
        source: { projectId, name: `Project ${projectId}` },
        setStatus: "WIP",
        setCustomStatusId: QA,
        ...extra,
    };
};

describe("buildStatusFlow: rules arriving from other projects (MIP-2703)", () => {
    it("draws nothing for an empty answer, and nothing when it was never loaded", () => {
        expect(
            flowOf([], DEFAULT_ACTIONS, { incoming: [] }).nodes.some((n) => n.column === "arrives")
        ).toBe(false);
        const plain = flowOf([], DEFAULT_ACTIONS);
        const empty = flowOf([], DEFAULT_ACTIONS, { incoming: [] });
        expect(empty.nodes).toEqual(plain.nodes);
        expect(empty.edges).toEqual(plain.edges);
        expect(empty.incomingWithoutStatus).toEqual([]);
    });

    it("puts one box per source project in the arrives column, with a rule arrow to the status", () => {
        const flow = flowOf([], [], {
            incoming: [
                incoming(11),
                incoming(12, { setCustomStatusId: null, setStatus: "Closed" }),
            ],
        });
        const boxes = flow.nodes.filter((n) => n.column === "arrives");
        expect(boxes.map((n) => n.id)).toEqual([incomingNodeId(11), incomingNodeId(12)]);
        expect(boxes[0]).toMatchObject({ kind: "incoming", projectId: 11, name: "Project 11" });
        // A named status wins; a category alone goes to that category's default status.
        expect(arrows(flow)).toEqual([
            `rule ${incomingNodeId(11)}>${s(QA)}`,
            `rule ${incomingNodeId(12)}>${s(CLOSED)}`,
        ]);
        expect(flow.edges.every((e) => e.items.every((i) => i.kind === "incoming"))).toBe(true);
    });

    it("shares one arrow between rules of one source into one status, in the order sent", () => {
        const a = incoming(11, { name: "A" });
        const b = incoming(11, { name: "B" });
        const flow = flowOf([], [], { incoming: [a, b] });
        expect(flow.edges).toHaveLength(1);
        expect(flow.edges[0].items.map((i) => (i.kind === "incoming" ? i.rule.name : ""))).toEqual(
            ["A", "B"]
        );
    });

    it("counts a rule that arrives twice once", () => {
        const a = incoming(11);
        const flow = flowOf([], [], { incoming: [a, { ...a }] });
        expect(flow.edges[0].items).toHaveLength(1);
    });

    it("draws a rule that sets no status to no box, and lists it", () => {
        const quiet = incoming(11, { setStatus: null, setCustomStatusId: null });
        const flow = flowOf([], [], { incoming: [quiet] });
        expect(flow.nodes.some((n) => n.column === "arrives")).toBe(false);
        expect(flow.edges).toEqual([]);
        expect(flow.incomingWithoutStatus).toEqual([quiet]);
    });

    it("shows turned-off rules only with Show turned off, faded", () => {
        const off = incoming(11, { enabled: false });
        expect(flowOf([], [], { incoming: [off] }).edges).toEqual([]);
        const flow = flowOf([], [], { incoming: [off], showOff: true });
        expect(flow.edges).toHaveLength(1);
        expect(flow.edges[0].items[0]).toMatchObject({ kind: "incoming", off: true });
        expect(edgeFaded(flow.edges[0])).toBe(true);
    });

    it("keeps tasks and milestones apart, by what the rule applies to", () => {
        const task = incoming(11);
        const milestone = incoming(12, { appliesTo: "milestone" });
        const tasks = flowOf([], [], { incoming: [task, milestone] });
        expect(tasks.nodes.filter((n) => n.column === "arrives").map((n) => n.id)).toEqual([
            incomingNodeId(11),
        ]);
        const milestones = flowOf([], [], { incoming: [task, milestone], target: "milestone" });
        expect(milestones.nodes.filter((n) => n.column === "arrives").map((n) => n.id)).toEqual([
            incomingNodeId(12),
        ]);
    });

    it("gathers sources beyond six into one box that names them", () => {
        const sources = [21, 22, 23, 24, 25, 26, 27, 28];
        const flow = flowOf([], [], { incoming: sources.map((id) => incoming(id)) });
        const boxes = flow.nodes.filter((n) => n.column === "arrives");
        expect(boxes).toHaveLength(7);
        const more = boxes.find((n) => n.id === MORE_INCOMING_ID);
        expect(more).toMatchObject({ kind: "incoming", projectId: null });
        expect(more?.kind === "incoming" && more.others.map((o) => o.projectId)).toEqual([27, 28]);
        // Their rules still reach the status, on one arrow.
        expect(flow.edges.find((e) => e.source === MORE_INCOMING_ID)?.items).toHaveLength(2);
    });

    it("adds no warnings, and leaves the project's own arrows alone", () => {
        const own = rule({ name: "Own", setCustomStatusId: QA });
        const flow = flowOf([own], [], { incoming: [incoming(11)] });
        expect(ruleItem(flow, own.ruleId).warnings).toEqual([]);
        expect(flow.edges.filter((e) => e.source === s(WIP))).toHaveLength(1);
    });

    it("lays the arrives column to the left on a desktop and first on a phone, without a box on a box", () => {
        const flow = flowOf([], DEFAULT_ACTIONS, {
            incoming: [
                incoming(11),
                incoming(12, { setStatus: "Closed", setCustomStatusId: null }),
            ],
        });
        const labelOf = () => ({ text: "x", width: 40 });
        const across = layoutStatusFlow(flow, { direction: "across", labelOf });
        const at = (id: string) => across.nodes.find((n) => n.id === id)!;
        expect(at(incomingNodeId(11)).x).toBeLessThan(at(s(OPEN)).x);
        const down = layoutStatusFlow(flow, { direction: "down", labelOf });
        const top = (id: string) => down.nodes.find((n) => n.id === id)!.y;
        expect(top(incomingNodeId(11))).toBeLessThan(top(s(OPEN)));
        for (const layout of [across, down]) {
            const boxes: Box[] = layout.nodes;
            boxes.forEach((a, i) =>
                boxes.slice(i + 1).forEach((b) => {
                    const apart =
                        a.x + a.width <= b.x ||
                        b.x + b.width <= a.x ||
                        a.y + a.height <= b.y ||
                        b.y + b.height <= a.y;
                    expect(apart).toBe(true);
                })
            );
        }
    });

    it("does not move the existing columns when nothing arrives", () => {
        const flow = flowOf([], DEFAULT_ACTIONS, { incoming: [] });
        const plain = layoutStatusFlow(flowOf([], DEFAULT_ACTIONS), {
            direction: "across",
            labelOf: () => ({ text: "x", width: 40 }),
        });
        const withEmpty = layoutStatusFlow(flow, {
            direction: "across",
            labelOf: () => ({ text: "x", width: 40 }),
        });
        expect(withEmpty.nodes).toEqual(plain.nodes);
    });
});
