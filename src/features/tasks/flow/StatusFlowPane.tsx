/**
 * The "Flow" tab of the project's "Statuses and automation" dialog (MIP-2623): the statuses,
 * and the moves the project's quick actions and rules make, as a diagram nothing can be
 * changed from. It reads what the dialog already loaded for the other tabs.
 */
import { useEffect, useMemo, useState } from "react";
import { Box, Button, Switch, ToggleButtonGroup } from "@mui/joy";

import { ErrorState } from "../../../components/ui/feedback/ErrorState";
import { SkeletonRows } from "../../../components/ui/feedback/Skeleton";
import { ModalFrame } from "../../../components/ui/modal/ModalFrame";
import { useAuth } from "../../../context/authState";
import { useIsMobile } from "../../../hooks/common/useIsMobile";
import {
    refreshProjectStatusActions,
    useProjectStatusActions,
} from "../../../hooks/tasks/useProjectStatusActions";
import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { g, type } from "../../../theme/tokens";
import type { ProjectStatusDef } from "../../../types/tasks";
import { LookupsContext, type Lookups } from "../automation/lookups";
import { loadIncomingRules } from "../automation/service";
import type { AutomationRule, IncomingRule, RuleList, RuleTarget } from "../automation/types";
import { buildStatusFlow, edgeWarned } from "./buildStatusFlow";
import { FlowCard } from "./FlowCard";
import { FlowList } from "./FlowList";
import { ACTION_COLOR, RULE_COLOR } from "./flowStyles";
import { COMPACT_LABEL_WIDTH, layoutStatusFlow } from "./layoutStatusFlow";
import { FlowSelection, StatusFlowCanvas } from "./StatusFlowCanvas";
import { useFlowText } from "./useFlowText";

export type StatusFlowPaneProps = {
    projectId: number;
    /** The project's statuses; empty until it sets them up. */
    rows: ProjectStatusDef[];
    /** The rules as the Automation tab read them: null while loading. Undefined where the
     *  dialog has no rules to show. */
    rules: RuleList | "failed" | null | undefined;
    lookups: Lookups;
    /** The layer of the dialog this sits in. */
    layer: number;
    onReloadRules: () => void;
    onEditRule: (rule: AutomationRule) => void;
    onEditAction: (actionId: number) => void;
    onOpenTab: (tab: "automation" | "quickActions") => void;
};

/** What is looked at: the same in the tab and over the whole screen. */
type FlowChoice = { target: RuleTarget; showOff: boolean; view: "diagram" | "list" };

const FIRST_CHOICE: FlowChoice = { target: "task", showOff: false, view: "diagram" };
const NO_RULES: RuleList = { rules: [], planAllows: false };
const touchSx = { "@media (pointer: coarse)": { minHeight: 44 } } as const;
const quietSx = { ...type("body-xs"), color: g.text.tertiary } as const;

const Line = ({ color, dashed }: { color: string; dashed?: boolean }) => (
    <Box
        aria-hidden="true"
        component="span"
        sx={{ width: 22, borderTop: `2px ${dashed ? "dashed" : "solid"} ${color}` }}
    />
);

const FlowView = ({
    data,
    incoming,
    incomingFailed,
    actions,
    full,
    onFullScreen,
    ...props
}: StatusFlowPaneProps & {
    choice: FlowChoice;
    onChoice: (change: Partial<FlowChoice>) => void;
    data: RuleList;
    /** Rules of other projects that move items here; empty until loaded, or where not allowed. */
    incoming: readonly IncomingRule[];
    incomingFailed: boolean;
    actions: ReturnType<typeof useProjectStatusActions>;
    /** Over the whole screen: the canvas takes the height. */
    full?: boolean;
    onFullScreen?: () => void;
}) => {
    const { rows, onOpenTab, choice, onChoice } = props;
    const { t, locale } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;
    const { target, showOff, view } = choice;
    const [selection, setSelection] = useState<FlowSelection>(null);
    // A phone's diagram runs top to bottom, and its arrows carry icons alone.
    const phone = useIsMobile();
    const listed = view === "list";

    const flow = useMemo(
        () =>
            buildStatusFlow({
                statuses: rows,
                rules: data.rules,
                incoming,
                actions: actions.actions,
                target,
                showOff,
            }),
        [rows, data.rules, incoming, actions.actions, target, showOff]
    );
    const text = useFlowText(flow, target);
    // Every label is part of what the layout reads, so it follows the language too.
    const labels = flow.edges.map((e) => text.labelOf(e).text).join("\n");
    const layout = useMemo(
        () =>
            layoutStatusFlow(flow, {
                direction: phone ? "down" : "across",
                labelOf: phone
                    ? (edge) => ({
                          ...text.labelOf(edge),
                          // A second icon where there is a warning to show.
                          width: edgeWarned(edge) ? COMPACT_LABEL_WIDTH + 16 : COMPACT_LABEL_WIDTH,
                      })
                    : text.labelOf,
            }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [flow, labels, phone]
    );

    // Only where the switch would change the picture shown.
    const anyOff =
        data.rules.some(
            (r) =>
                (r.appliesTo ?? "task") === target &&
                (r.movesTask || !!r.setStatus) &&
                !r.enabled &&
                !r.disabledReason
        ) ||
        actions.actions.some((a) => !a.enabled) ||
        incoming.some((r) => (r.appliesTo ?? "task") === target && !r.enabled);
    const withoutMove = flow.rulesWithoutMove.length;

    const link = (tab: "automation" | "quickActions", label: string) => (
        <Button
            color="neutral"
            size="sm"
            sx={{ minHeight: 0, px: 0.5, py: 0.25, ...type("body-xs"), ...touchSx }}
            variant="plain"
            onClick={() => onOpenTab(tab)}
        >
            {label}
        </Button>
    );

    const card = selection && (
        <FlowCard
            canManage={actions.canManage}
            flow={flow}
            inline={listed}
            layout={layout}
            planAllows={data.planAllows}
            rules={data.rules}
            selection={selection}
            target={target}
            text={text}
            onEditAction={props.onEditAction}
            onEditRule={props.onEditRule}
            onSelect={setSelection}
        />
    );

    return (
        <Box
            data-testid="status-flow"
            sx={{
                display: "flex",
                flexDirection: "column",
                gap: 1,
                pb: full ? 0 : 1.5,
                ...(full && { flex: 1, minHeight: 0 }),
            }}
        >
            <Box
                sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                }}
            >
                <ToggleButtonGroup
                    aria-label={words.kindLabel}
                    size="sm"
                    value={target}
                    onChange={(_e, next) => {
                        if (!next) return;
                        onChoice({ target: next as RuleTarget });
                        setSelection(null);
                    }}
                >
                    <Button sx={touchSx} value="task">
                        {words.tasks}
                    </Button>
                    <Button sx={touchSx} value="milestone">
                        {words.milestones}
                    </Button>
                </ToggleButtonGroup>
                <ToggleButtonGroup
                    aria-label={words.viewLabel}
                    size="sm"
                    sx={{ marginInlineStart: "auto" }}
                    value={view}
                    onChange={(_e, next) => {
                        if (!next) return;
                        onChoice({ view: next as FlowChoice["view"] });
                        setSelection(null);
                    }}
                >
                    <Button sx={touchSx} value="diagram">
                        {words.viewDiagram}
                    </Button>
                    <Button sx={touchSx} value="list">
                        {words.viewList}
                    </Button>
                </ToggleButtonGroup>
                {(anyOff || showOff) && (
                    <Box
                        component="label"
                        sx={{
                            ...type("body-sm"),
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 1,
                            color: g.text.secondary,
                            cursor: "pointer",
                            ...touchSx,
                        }}
                    >
                        {words.showOff}
                        <Switch
                            checked={showOff}
                            size="sm"
                            slotProps={{ input: { role: "switch" } }}
                            onChange={(e) => {
                                onChoice({ showOff: e.target.checked });
                                setSelection(null);
                            }}
                        />
                    </Box>
                )}
            </Box>
            <LookupsContext.Provider value={props.lookups}>
                <Box
                    sx={{
                        position: "relative",
                        border: `1px solid ${g.border.subtle}`,
                        borderRadius: g.radius.md,
                        background: listed ? g.surface.raised : g.bg.default,
                        overflow: listed ? "auto" : "hidden",
                        ...(full
                            ? { flex: 1, minHeight: 0 }
                            : !listed && {
                                  height: {
                                      xs: "clamp(360px, 60vh, 640px)",
                                      md: "clamp(320px, 52vh, 600px)",
                                  },
                              }),
                    }}
                >
                    {listed ? (
                        <FlowList
                            card={card}
                            flow={flow}
                            selection={selection}
                            text={text}
                            onSelect={setSelection}
                        />
                    ) : (
                        <>
                            {/* A picture of left to right: it does not mirror. */}
                            <Box dir="ltr" sx={{ position: "absolute", inset: 0 }}>
                                <StatusFlowCanvas
                                    // A different picture is fitted afresh.
                                    key={`${target}-${showOff}-${phone}`}
                                    compact={phone}
                                    flow={flow}
                                    layout={layout}
                                    selection={selection}
                                    text={text}
                                    onFullScreen={onFullScreen}
                                    onSelect={setSelection}
                                />
                            </Box>
                            {card}
                        </>
                    )}
                </Box>
            </LookupsContext.Provider>
            {flow.edges.length === 0 && (
                <Box
                    data-testid="flow-empty"
                    sx={{
                        ...type("body-sm"),
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 0.5,
                        color: g.text.secondary,
                    }}
                >
                    {words.nothing}
                    {link("quickActions", words.openQuickActions)}
                    {props.rules !== undefined && link("automation", words.openAutomation)}
                </Box>
            )}
            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
                <Box
                    sx={{
                        ...type("body-xs"),
                        display: "flex",
                        flexWrap: "wrap",
                        columnGap: 2,
                        rowGap: 0.5,
                        color: g.text.secondary,
                    }}
                >
                    <Box
                        component="span"
                        sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}
                    >
                        <Line color={ACTION_COLOR} />
                        {words.legendAction}
                    </Box>
                    <Box
                        component="span"
                        sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}
                    >
                        <Line color={RULE_COLOR} dashed />
                        {words.legendRule}
                    </Box>
                </Box>
                <Box sx={quietSx}>{words.ownMoves}</Box>
                {incomingFailed && (
                    <Box data-testid="flow-incoming-failed" sx={quietSx}>
                        {words.incomingFailed}
                    </Box>
                )}
                {flow.incomingWithoutStatus.length > 0 && (
                    <Box data-testid="flow-incoming-no-status" sx={quietSx}>
                        {fmt(words.incomingNoStatus, {
                            names: new Intl.ListFormat(locale).format(
                                flow.incomingWithoutStatus.map(
                                    (r) => `${r.source.name}: ${r.name}`
                                )
                            ),
                        })}
                    </Box>
                )}
                {withoutMove > 0 && (
                    <Box
                        sx={{
                            ...quietSx,
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                        }}
                    >
                        {fmt(words.noStatusRules, { count: withoutMove })}
                        {link("automation", words.openAutomation)}
                    </Box>
                )}
            </Box>
        </Box>
    );
};

export const StatusFlowPane = (props: StatusFlowPaneProps) => {
    const { projectId, rules, layer, onReloadRules, onEditRule, onEditAction, onOpenTab } = props;
    const { t } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;
    const { accessToken } = useAuth();
    const actions = useProjectStatusActions(projectId, accessToken);
    const [fullScreen, setFullScreen] = useState(false);
    const [choice, setChoice] = useState(FIRST_CHOICE);
    // Rules of other projects are read once the dialog's own rules are in, so only for the people
    // who see those (the server also answers only owners and editors). A failed read hides the
    // arriving boxes and leaves one quiet line, never an error over the diagram.
    const rulesLoaded = rules !== undefined && rules !== null && rules !== "failed";
    const [arriving, setArriving] = useState<{
        rules: IncomingRule[];
        failed: boolean;
    }>({ rules: [], failed: false });
    useEffect(() => {
        if (!rulesLoaded) return;
        let current = true;
        void loadIncomingRules(projectId, accessToken).then((res) => {
            if (!current) return;
            setArriving(
                res.ok
                    ? { rules: res.data.rules ?? [], failed: false }
                    : { rules: [], failed: true }
            );
        });
        return () => {
            current = false;
        };
    }, [rulesLoaded, projectId, accessToken]);
    const onChoice = (change: Partial<FlowChoice>) =>
        setChoice((previous) => ({ ...previous, ...change }));

    const data = rules === undefined ? NO_RULES : rules;
    const actionsFailed = actions.failed && actions.actions.length === 0;
    if (data === "failed" || actionsFailed) {
        return (
            <ErrorState
                size="sm"
                title={words.loadFailed}
                onRetry={() => {
                    if (data === "failed") onReloadRules();
                    void refreshProjectStatusActions(projectId, accessToken, {
                        afterChange: true,
                    });
                }}
            />
        );
    }
    if (data === null || !actions.loaded) {
        return <SkeletonRows count={6} label={words.loading} />;
    }

    // An editor opens in the dialog behind: the full screen has to go first.
    const leaving = {
        onEditRule: (rule: AutomationRule) => {
            setFullScreen(false);
            onEditRule(rule);
        },
        onEditAction: (actionId: number) => {
            setFullScreen(false);
            onEditAction(actionId);
        },
        onOpenTab: (tab: "automation" | "quickActions") => {
            setFullScreen(false);
            onOpenTab(tab);
        },
    };

    return (
        <>
            <FlowView
                {...props}
                actions={actions}
                choice={choice}
                data={data}
                incoming={arriving.rules}
                incomingFailed={arriving.failed}
                onChoice={onChoice}
                onFullScreen={() => setFullScreen(true)}
            />
            {fullScreen && (
                <ModalFrame
                    hostZIndex={layer}
                    size="canvas"
                    title={words.diagramLabel}
                    fillBody
                    fullScreenOnMobile
                    open
                    onClose={() => setFullScreen(false)}
                >
                    <FlowView
                        {...props}
                        {...leaving}
                        // Above the full screen, for the pickers of a card.
                        actions={actions}
                        choice={choice}
                        data={data}
                        incoming={arriving.rules}
                        incomingFailed={arriving.failed}
                        lookups={{ ...props.lookups, popupZ: layer + 20 }}
                        full
                        onChoice={onChoice}
                    />
                </ModalFrame>
            )}
        </>
    );
};

export default StatusFlowPane;
