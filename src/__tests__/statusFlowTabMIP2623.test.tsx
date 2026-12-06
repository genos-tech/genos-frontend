/**
 * The Flow tab of "Statuses and automation" (MIP-2623): it draws what the other tabs hold,
 * says what each arrow does, warns, and sends someone who may change it to the right editor.
 * The canvas itself needs a browser's layout, so it is stood in for by its buttons here.
 */
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AutomationRule } from "../features/tasks/automation/types";
import { ModalProjectStatuses } from "../features/tasks/components/statuses/ModalProjectStatuses";
import type { StatusFlowCanvasProps } from "../features/tasks/flow/StatusFlowCanvas";
// The dialog loads the pane with `lazy()`. Imported here so that it is already in memory when a
// test opens the tab: else the first test's wait also covers transforming and importing the module,
// which under load took longer than the wait allows (MIP-2682).
import "../features/tasks/flow/StatusFlowPane";

import {
    __resetProjectStatusActionsStore,
    setProjectStatusActions,
} from "../hooks/tasks/useProjectStatusActions";
import {
    __resetProjectStatusesStore,
    setProjectStatuses,
} from "../hooks/tasks/useProjectStatuses";
import { ar } from "../i18n/locales/ar";
import { enFull as en } from "../i18n/locales/en/full";
import { es } from "../i18n/locales/es";
import { fr } from "../i18n/locales/fr";
import { hi } from "../i18n/locales/hi";
import { ja } from "../i18n/locales/ja";
import { zh } from "../i18n/locales/zh";
import { ProjectStatusAction, ProjectStatusDef } from "../types/tasks";

vi.mock("../context/authState", () => ({ useAuth: () => ({ accessToken: "t" }) }));
vi.mock("../features/tasks/flow/StatusFlowCanvas", () => ({
    StatusFlowCanvas: ({ flow, text, onSelect, onFullScreen }: StatusFlowCanvasProps) => (
        <div data-testid="canvas">
            {flow.nodes.map((n) => (
                <button
                    key={n.id}
                    type="button"
                    onClick={() => onSelect({ kind: "node", id: n.id })}
                >
                    box {text.nodeName(n)}
                </button>
            ))}
            {flow.edges.map((e) => (
                <button
                    key={e.id}
                    type="button"
                    onClick={() => onSelect({ kind: "edge", id: e.id })}
                >
                    {text.arrowName(e)}
                </button>
            ))}
            {onFullScreen && (
                <button type="button" onClick={onFullScreen}>
                    full
                </button>
            )}
        </div>
    ),
}));
vi.mock("../features/tasks/services/projectStatuses", () => ({
    loadProjectStatuses: vi.fn().mockResolvedValue(null),
    reorderProjectStatuses: vi.fn(),
    deleteProjectStatus: vi.fn(),
    createProjectStatus: vi.fn(),
    updateProjectStatus: vi.fn(),
    setBoardColumnsPerStatus: vi.fn(),
}));
vi.mock("../features/tasks/services/projectStatusActions", () => ({
    loadProjectStatusActions: vi.fn().mockResolvedValue(null),
    createProjectStatusAction: vi.fn(),
    updateProjectStatusAction: vi.fn(),
    deleteProjectStatusAction: vi.fn(),
    reorderProjectStatusActions: vi.fn(),
}));
const loadRules = vi.fn();
const loadIncomingRules = vi.fn();
vi.mock("../features/tasks/automation/service", () => ({
    loadRules: (...args: unknown[]) => loadRules(...args),
    loadIncomingRules: (...args: unknown[]) => loadIncomingRules(...args),
    createRule: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    dryRunRule: vi.fn(),
    orderRules: vi.fn(),
    loadRuns: vi.fn(),
}));
vi.mock("../features/tasks/sprint-milestone/services/loadProjectMilestones", () => ({
    loadProjectMilestones: vi.fn().mockResolvedValue({ milestones: [] }),
}));
vi.mock("../features/tasks/sprint-milestone/services/loadProjectSprints", () => ({
    loadProjectSprints: vi.fn().mockResolvedValue({ sprints: [] }),
}));
vi.mock("../hooks/tasks/useProjectCustomFields", () => ({
    useProjectCustomFields: () => ({ fields: [], loaded: true }),
}));

const status = (
    statusId: number,
    name: string,
    category: string,
    builtinKey: string | null
): ProjectStatusDef => ({
    statusId,
    name,
    category,
    builtinKey,
    color: "",
    sortOrder: statusId,
    isDefault: builtinKey != null,
    isArchived: false,
    canTurnOff: true,
    canDelete: builtinKey == null,
});

const ROWS = [
    status(1, "Open", "Open", "Open"),
    status(3, "WIP", "WIP", "WIP"),
    status(4, "QA", "WIP", null),
    status(6, "Closed", "Closed", "Closed"),
];

const ACTION: ProjectStatusAction = {
    actionId: 11,
    beforeStatusId: 1,
    afterStatusId: 3,
    beforeKey: "Open",
    afterKey: "WIP",
    title: "Pick it up",
    defaultKey: "start",
    enabled: true,
};

const rule = (ruleId: number, extra: Partial<AutomationRule> = {}): AutomationRule => ({
    ruleId,
    name: `Rule ${ruleId}`,
    position: ruleId,
    enabled: true,
    disabledReason: "",
    triggerType: "status_changed",
    triggerValue: { status: "WIP" },
    conditions: [],
    movesTask: false,
    appliesTo: "task",
    destination: null,
    setStatus: "WIP",
    setCustomStatusId: 4,
    setAssigneeId: null,
    addTag: null,
    ownerId: "u1",
    ...extra,
});

const RULES = [
    rule(1, { name: "To QA" }),
    rule(2, { name: "Also to Closed", setStatus: "Closed", setCustomStatusId: null }),
    rule(3, { name: "Tag only", setStatus: null, setCustomStatusId: null, addTag: "x" }),
];

const automation = {
    projects: [],
    members: [],
    myself: { userId: "u1" } as never,
    profiles: {},
    chats: [],
};

const open = () => {
    render(
        <CssVarsProvider>
            <ModalProjectStatuses automation={automation} projectId={7} open onClose={vi.fn()} />
        </CssVarsProvider>
    );
    fireEvent.click(screen.getByRole("tab", { name: en.tasks.statusFlow.tab }));
};

beforeEach(() => {
    __resetProjectStatusesStore();
    __resetProjectStatusActionsStore();
    setProjectStatuses(7, { statuses: ROWS, canManage: true });
    setProjectStatusActions(7, { actions: [ACTION], canManage: true, canAct: true });
    loadRules.mockResolvedValue({ ok: true, data: { rules: RULES, planAllows: true } });
    loadIncomingRules.mockReset();
    loadIncomingRules.mockResolvedValue({ ok: true, data: { rules: [] } });
});
afterEach(cleanup);

const words = en.tasks.statusFlow;
const actionArrow = "Quick action Pick it up: Open to WIP";

describe("the Flow tab", () => {
    it("draws the quick actions and rules, and says what is not drawn", async () => {
        open();
        expect(await screen.findByRole("button", { name: actionArrow })).toBeTruthy();
        expect(
            screen.getByRole("button", { name: /Automation rule To QA: WIP to QA/ })
        ).toBeTruthy();
        expect(screen.getByText(words.ownMoves)).toBeTruthy();
        expect(screen.getByText("1 rule doesn't change status.")).toBeTruthy();
    });

    it("warns on a rule that never runs, without blocking anything", async () => {
        open();
        fireEvent.click(
            await screen.findByRole("button", {
                name: new RegExp(`Also to Closed.*${words.warning}`),
            })
        );
        const card = screen.getByTestId("flow-card");
        expect(within(card).getByText(/Never runs: “To QA”/)).toBeTruthy();
        expect(within(card).getByText(words.noChainAlways)).toBeTruthy();
    });

    it("opens the rule's editor from its card", async () => {
        open();
        fireEvent.click(await screen.findByRole("button", { name: /Automation rule To QA/ }));
        fireEvent.click(screen.getByRole("button", { name: words.editRule }));
        expect(await screen.findByDisplayValue("To QA")).toBeTruthy();
    });

    it("opens the quick action's editor from its card", async () => {
        open();
        fireEvent.click(await screen.findByRole("button", { name: actionArrow }));
        fireEvent.click(screen.getByRole("button", { name: words.editAction }));
        expect(await screen.findByDisplayValue("Pick it up")).toBeTruthy();
    });

    it("offers no editing to someone who cannot manage", async () => {
        setProjectStatusActions(7, { actions: [ACTION], canManage: false, canAct: false });
        open();
        fireEvent.click(await screen.findByRole("button", { name: actionArrow }));
        expect(screen.getByTestId("flow-card")).toBeTruthy();
        expect(screen.queryByRole("button", { name: words.editAction })).toBeNull();
    });

    it("lists a status's arrows, and Escape closes the card but not the dialog", async () => {
        open();
        fireEvent.click(await screen.findByRole("button", { name: "box WIP" }));
        const card = screen.getByTestId("flow-card");
        expect(within(card).getByText(words.into)).toBeTruthy();
        expect(within(card).getByText(words.outOf)).toBeTruthy();
        fireEvent.keyDown(card, { key: "Escape" });
        expect(screen.queryByTestId("flow-card")).toBeNull();
        expect(screen.getByTestId("status-flow")).toBeTruthy();
    });

    it("shows the milestone rules on their own", async () => {
        open();
        await screen.findByRole("button", { name: actionArrow });
        fireEvent.click(screen.getByRole("button", { name: words.milestones }));
        expect(screen.queryByRole("button", { name: /Automation rule/ })).toBeNull();
        // Quick actions are one list for both.
        expect(screen.getByRole("button", { name: actionArrow })).toBeTruthy();
    });

    it("still draws the quick actions where the rules could not be read", async () => {
        loadRules.mockResolvedValue({ ok: false });
        open();
        expect(await screen.findByText(words.loadFailed)).toBeTruthy();
    });

    it("says so when nothing connects the statuses", async () => {
        setProjectStatusActions(7, { actions: [], canManage: true, canAct: true });
        loadRules.mockResolvedValue({ ok: true, data: { rules: [], planAllows: false } });
        open();
        expect(await screen.findByTestId("flow-empty")).toBeTruthy();
    });

    it("opens the same diagram over the whole screen", async () => {
        open();
        fireEvent.click(await screen.findByRole("button", { name: "full" }));
        expect(screen.getAllByTestId("canvas")).toHaveLength(2);
    });

    it("says the same as a list, with the card under the move", async () => {
        open();
        await screen.findByRole("button", { name: actionArrow });
        fireEvent.click(screen.getByRole("button", { name: words.viewList }));
        expect(screen.queryByTestId("canvas")).toBeNull();
        const list = screen.getByTestId("flow-list");
        // Every status is read, and a gap in the flow is said.
        expect(within(list).getByRole("heading", { name: "Closed" })).toBeTruthy();
        expect(within(list).getAllByText(words.noWayOut).length).toBeGreaterThan(0);
        const move = within(list).getByRole("button", { name: actionArrow });
        fireEvent.click(move);
        expect(move.getAttribute("aria-expanded")).toBe("true");
        const card = screen.getByTestId("flow-card");
        expect(within(card).getByRole("button", { name: words.editAction })).toBeTruthy();
        fireEvent.keyDown(card, { key: "Escape" });
        expect(screen.queryByTestId("flow-card")).toBeNull();
        expect(screen.getByTestId("flow-list")).toBeTruthy();
    });

    it("keeps what is looked at when it goes over the whole screen", async () => {
        open();
        await screen.findByRole("button", { name: actionArrow });
        fireEvent.click(screen.getByRole("button", { name: words.milestones }));
        fireEvent.click(screen.getByRole("button", { name: "full" }));
        const pressed = screen
            .getAllByRole("button", { name: words.milestones, hidden: true })
            .map((b) => b.getAttribute("aria-pressed"));
        expect(pressed).toEqual(["true", "true"]);
    });

    it("says that a rule with no arrow needs fixing", async () => {
        loadRules.mockResolvedValue({
            ok: true,
            data: {
                rules: [
                    rule(9, {
                        name: "Stays in QA",
                        enabled: false,
                        disabledReason: "bad_status",
                        triggerValue: { custom_status_id: 4 },
                    }),
                ],
                planAllows: true,
            },
        });
        open();
        fireEvent.click(await screen.findByRole("button", { name: "box QA" }));
        const line = screen.getByTestId("flow-self-rule");
        expect(within(line).getByText("Stays in QA")).toBeTruthy();
        expect(within(line).getByText(words.needsFix)).toBeTruthy();
    });

    it("draws nothing new when no other project's rule arrives", async () => {
        open();
        await screen.findByRole("button", { name: actionArrow });
        expect(loadIncomingRules).toHaveBeenCalledWith(7, "t");
        expect(screen.queryByText(/Arrives from/)).toBeNull();
        expect(screen.queryByTestId("flow-incoming-failed")).toBeNull();
    });

    it("draws the box and arrow of a rule that arrives, and its card has no Edit button", async () => {
        loadIncomingRules.mockResolvedValue({
            ok: true,
            data: {
                rules: [
                    {
                        ruleId: 900,
                        name: "Send to QA",
                        enabled: true,
                        disabledReason: "",
                        appliesTo: "task",
                        triggerType: "tag_added",
                        source: { projectId: 21, name: "Design" },
                        setStatus: "WIP",
                        setCustomStatusId: 4,
                    },
                ],
            },
        });
        open();
        expect(
            await screen.findByRole("button", { name: "box Arrives from Design" })
        ).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", {
                name: "Automation rule Send to QA: Arrives from Design to QA",
            })
        );
        const card = screen.getByTestId("flow-card");
        expect(
            within(card).getByText("A rule in Design moves the item here when a tag is added.")
        ).toBeTruthy();
        expect(within(card).queryByRole("button", { name: words.editRule })).toBeNull();
    });

    it("keeps the diagram and shows one quiet line when the arriving rules cannot be read", async () => {
        loadIncomingRules.mockResolvedValue({ ok: false, code: "", field: "" });
        open();
        expect(await screen.findByTestId("flow-incoming-failed")).toBeTruthy();
        expect(screen.getByRole("button", { name: actionArrow })).toBeTruthy();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("does not look for arriving rules where the dialog has no rules to show", async () => {
        loadRules.mockResolvedValue({ ok: false });
        open();
        await screen.findByText(words.loadFailed);
        expect(loadIncomingRules).not.toHaveBeenCalled();
    });

    it("has every string in all 7 locales", () => {
        const keys = Object.keys(en.tasks.statusFlow).sort();
        for (const dict of [ja, zh, es, fr, hi, ar]) {
            expect(Object.keys(dict.tasks?.statusFlow ?? {}).sort()).toEqual(keys);
        }
    });
});
