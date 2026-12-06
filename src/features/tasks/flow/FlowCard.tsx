/**
 * What a clicked arrow or status says (MIP-2623): each rule or quick action in words, what to
 * know about it, and the way to its editor for someone who may change it.
 */
import { ReactNode, useEffect, useRef } from "react";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import TouchAppRoundedIcon from "@mui/icons-material/TouchAppRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { Box, Button, IconButton } from "@mui/joy";

import { fmt, useTranslation } from "../../../i18n";
import { withTasks } from "../../../i18n/sections/tasks";
import { focusRing, g, type } from "../../../theme/tokens";
import { isHidden, turnedOffCode } from "../automation/helpers";
import { RuleSummary } from "../automation/RuleSentence";
import type { AutomationRule, RuleTarget } from "../automation/types";
import { reasonText, useAutomationWords, wordsFor } from "../automation/words";
import { useCategoryName } from "../components/statuses/useCategoryName";
import type { FlowItem, StatusFlow, StatusFlowEdge } from "./buildStatusFlow";
import { arrowColor } from "./flowStyles";
import type { FlowLayout } from "./layoutStatusFlow";
import { SelfRule } from "./SelfRule";
import type { FlowSelection } from "./StatusFlowCanvas";
import type { FlowText } from "./useFlowText";

export type FlowCardProps = {
    flow: StatusFlow;
    layout: FlowLayout;
    text: FlowText;
    selection: NonNullable<FlowSelection>;
    target: RuleTarget;
    /** All rules, to name the ones a warning is about. */
    rules: readonly AutomationRule[];
    /** May change statuses, rules and actions here. */
    canManage: boolean;
    /** The plan lets rules be edited. */
    planAllows: boolean;
    onSelect: (selection: FlowSelection) => void;
    /** In the list: under the move it is about, not over a canvas. */
    inline?: boolean;
    onEditRule: (rule: AutomationRule) => void;
    onEditAction: (actionId: number) => void;
};

const quietSx = { ...type("body-xs"), color: g.text.tertiary } as const;

const Warning = ({ children }: { children: ReactNode }) => (
    <Box
        data-testid="flow-warning"
        sx={{
            ...type("body-xs"),
            display: "flex",
            alignItems: "flex-start",
            gap: 0.5,
            color: g.warning.text,
        }}
    >
        <WarningAmberRoundedIcon sx={{ fontSize: 14, color: "inherit", mt: "1px" }} />
        <span>{children}</span>
    </Box>
);

const Item = ({
    item,
    edge,
    ...props
}: FlowCardProps & { item: FlowItem; edge: StatusFlowEdge }) => {
    const { rules, canManage, planAllows, text, target, onEditRule, onEditAction } = props;
    const { t, locale } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;
    const automation = useAutomationWords(target);
    const categoryName = useCategoryName();
    const rule = item.kind === "rule" ? item : null;
    const from = text.nameOf(edge.source);
    const to = text.nameOf(edge.target);
    const nameOfRule = (id: number) => rules.find((r) => r.ruleId === id)?.name ?? "";
    // A rule of another project is changed in that project, so it has no button here.
    const editable =
        item.kind === "rule"
            ? canManage && planAllows && !isHidden(item.rule)
            : item.kind === "action"
              ? canManage && item.action.actionId != null
              : false;
    const Icon =
        item.kind === "action"
            ? TouchAppRoundedIcon
            : rule?.needsFix
              ? ErrorOutlineRoundedIcon
              : BoltRoundedIcon;
    const arrivesFrom = item.kind === "incoming" ? item.rule.source.name : "";
    const triggerWord = (type: string) =>
        type === "created"
            ? words.trigCreated
            : type === "status_changed"
              ? words.trigStatus
              : type === "tag_added"
                ? words.trigTag
                : words.trigAssignee;
    return (
        <Box
            component="li"
            sx={{
                display: "flex",
                flexDirection: "column",
                gap: 0.5,
                py: 1.25,
                "&:not(:first-of-type)": { borderTop: `1px solid ${g.border.subtle}` },
            }}
        >
            <Box
                sx={{
                    ...type("body-xs"),
                    display: "flex",
                    alignItems: "center",
                    gap: 0.5,
                    fontWeight: 600,
                    color: g.text.secondary,
                }}
            >
                <Icon
                    sx={{
                        fontSize: 14,
                        color: arrowColor(
                            item.kind === "action" ? "action" : "rule",
                            rule?.needsFix
                        ),
                    }}
                />
                {item.kind === "action" ? words.kindAction : words.kindRule}
            </Box>
            <Box sx={{ ...type("title-sm"), color: g.text.primary, overflowWrap: "anywhere" }}>
                <bdi>{text.itemTitle(item)}</bdi>
            </Box>
            <Box sx={quietSx}>{fmt(t.tasks.quickActions.pair, { before: from, after: to })}</Box>
            {item.kind === "incoming" ? (
                <>
                    <Box sx={{ ...type("body-sm"), color: g.text.secondary }}>
                        {fmt(words.incomingBody, {
                            project: arrivesFrom,
                            trigger: triggerWord(item.rule.triggerType),
                        })}
                    </Box>
                    {item.off && <Box sx={quietSx}>{words.off}</Box>}
                </>
            ) : item.kind === "rule" ? (
                <>
                    <RuleSummary rule={item.rule} />
                    {item.anyOfCategory && (
                        <Box sx={quietSx}>
                            {fmt(words.anyOfCategory, {
                                category: categoryName(item.anyOfCategory),
                            })}
                        </Box>
                    )}
                    {item.order.total > 1 && (
                        <Box sx={quietSx}>{fmt(words.order, item.order)}</Box>
                    )}
                    {item.needsFix && (
                        <Warning>
                            {fmt(automation.turnedOff, {
                                reason: reasonText(
                                    wordsFor(automation, item.rule.appliesTo),
                                    turnedOffCode(item.rule)
                                ),
                            })}
                        </Warning>
                    )}
                    {item.warnings.map((w) => (
                        <Warning key={w.kind}>
                            {w.kind === "neverRuns"
                                ? fmt(words.neverRuns, { rule: nameOfRule(w.byRuleId) })
                                : fmt(words.noChain, {
                                      rules: new Intl.ListFormat(locale).format(
                                          w.afterRuleIds.map((id) => `“${nameOfRule(id)}”`)
                                      ),
                                  })}
                        </Warning>
                    ))}
                    {item.off && <Box sx={quietSx}>{words.off}</Box>}
                </>
            ) : (
                <>
                    <Box sx={{ ...type("body-sm"), color: g.text.secondary }}>
                        {fmt(words.actionBody, { from, to })}
                    </Box>
                    {item.off && <Box sx={quietSx}>{words.off}</Box>}
                    {item.statusOff && <Box sx={quietSx}>{words.actionStatusOff}</Box>}
                </>
            )}
            {editable && (
                <Button
                    color="neutral"
                    size="sm"
                    variant="outlined"
                    sx={{
                        alignSelf: "flex-start",
                        mt: 0.5,
                        "@media (pointer: coarse)": { minHeight: 44 },
                    }}
                    onClick={() => {
                        if (item.kind === "rule") onEditRule(item.rule);
                        else if (item.kind === "action")
                            onEditAction(item.action.actionId as number);
                    }}
                >
                    {item.kind === "rule" ? words.editRule : words.editAction}
                </Button>
            )}
        </Box>
    );
};

export const FlowCard = (props: FlowCardProps) => {
    const { flow, layout, text, selection, onSelect, inline } = props;
    const { t, locale } = useTranslation(withTasks);
    const words = t.tasks.statusFlow;
    const root = useRef<HTMLDivElement>(null);
    // The focus comes to the card, and goes back to what opened it when the card closes.
    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null;
        root.current?.focus({ preventScroll: true });
        // Under its row in the list, it may open below the edge of the screen.
        if (inline) root.current?.scrollIntoView?.({ block: "nearest" });
        return () => {
            // Pressing another arrow moved the focus there already: it is left where it is.
            const active = document.activeElement;
            if (active && active !== document.body) return;
            if (opener?.isConnected) opener.focus({ preventScroll: true });
        };
    }, [selection.id, inline]);

    const node = selection.kind === "node" ? flow.nodes.find((n) => n.id === selection.id) : null;
    const bundle =
        selection.kind !== "edge"
            ? []
            : inline
              ? [selection.id]
              : (layout.edges.find((e) => e.id === selection.id)?.bundle ?? [selection.id]);
    const arrows = flow.edges.filter((e) => bundle.includes(e.id));
    if (!node && !arrows.length) return null;

    const into = node ? flow.edges.filter((e) => e.target === node.id) : [];
    const outOf = node ? flow.edges.filter((e) => e.source === node.id) : [];
    const stays = node ? flow.selfRules.filter((r) => r.nodeId === node.id) : [];

    const group = (title: string, edges: StatusFlowEdge[]) =>
        edges.length > 0 && (
            <Box sx={{ pt: 1 }}>
                <Box component="h4" sx={{ ...quietSx, fontWeight: 600, m: 0 }}>
                    {title}
                </Box>
                <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                    {edges.map((edge) => (
                        <Box key={edge.id} component="li">
                            <Box
                                aria-label={text.arrowName(edge)}
                                component="button"
                                type="button"
                                sx={{
                                    ...type("body-sm"),
                                    display: "flex",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                    columnGap: 0.75,
                                    width: "100%",
                                    minHeight: 32,
                                    px: 0.5,
                                    background: "none",
                                    border: 0,
                                    borderRadius: g.radius.sm,
                                    color: g.text.primary,
                                    font: "inherit",
                                    textAlign: "start",
                                    cursor: "pointer",
                                    "@media (pointer: coarse)": { minHeight: 44 },
                                    "&:hover": { background: g.hover },
                                    "&:focus:not(:focus-visible)": { outline: "none" },
                                    "&:focus-visible": focusRing,
                                }}
                                onClick={() => onSelect({ kind: "edge", id: edge.id })}
                            >
                                <Box component="span" sx={{ color: arrowColor(edge.kind) }}>
                                    {edge.kind === "rule" ? "⚡" : "▶"}
                                </Box>
                                <bdi>{text.labelParts(edge).title}</bdi>
                                <Box component="span" sx={quietSx}>
                                    {fmt(t.tasks.quickActions.pair, {
                                        before: text.nameOf(edge.source),
                                        after: text.nameOf(edge.target),
                                    })}
                                </Box>
                            </Box>
                        </Box>
                    ))}
                </Box>
            </Box>
        );

    return (
        <Box
            ref={root}
            aria-label={words.details}
            data-testid="flow-card"
            role="region"
            tabIndex={-1}
            sx={{
                // Over the canvas: at its side, and a sheet from the bottom on a phone.
                ...(inline
                    ? { mx: 1, mb: 0.5 }
                    : {
                          position: "absolute",
                          zIndex: 5,
                          insetInlineEnd: { xs: 0, sm: 8 },
                          insetInlineStart: { xs: 0, sm: "auto" },
                          bottom: { xs: 0, sm: "auto" },
                          top: { xs: "auto", sm: 8 },
                          width: { sm: 280 },
                          maxHeight: { xs: "70%", sm: "calc(100% - 64px)" },
                          overflowY: "auto",
                          overscrollBehavior: "contain",
                          boxShadow: g.shadow.md,
                      }),
                px: 1.5,
                py: 0.5,
                background: g.surface.raised,
                border: `1px solid ${g.border.default}`,
                borderRadius: g.radius.md,
                "&:focus": { outline: "none" },
            }}
            onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                // The dialog stays open.
                e.preventDefault();
                e.stopPropagation();
                onSelect(null);
            }}
        >
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                    position: "sticky",
                    top: -4,
                    background: g.surface.raised,
                }}
            >
                <Box component="h3" sx={{ ...type("title-sm"), m: 0, minWidth: 0 }}>
                    {node ? <bdi>{text.nodeName(node)}</bdi> : words.details}
                </Box>
                <IconButton
                    aria-label={t.common.actions.close}
                    color="neutral"
                    size="sm"
                    sx={{ "@media (pointer: coarse)": { minWidth: 44, minHeight: 44 } }}
                    variant="plain"
                    onClick={() => onSelect(null)}
                >
                    <CloseRoundedIcon />
                </IconButton>
            </Box>
            {node ? (
                <Box sx={{ pb: 1 }}>
                    {node.kind === "incoming" && node.projectId == null && (
                        <Box sx={{ ...quietSx, pt: 1 }}>
                            {fmt(words.includes, {
                                projects: new Intl.ListFormat(locale).format(
                                    node.others.map((o) => o.name)
                                ),
                            })}
                        </Box>
                    )}
                    {group(node.kind === "incoming" ? words.arrivesInto : words.outOf, outOf)}
                    {group(words.into, into)}
                    {stays.length > 0 && (
                        <Box sx={{ pt: 1 }}>
                            <Box component="h4" sx={{ ...quietSx, fontWeight: 600, m: 0 }}>
                                {words.stays}
                            </Box>
                            {stays.map(({ item }) => (
                                <SelfRule key={item.rule.ruleId} item={item} />
                            ))}
                        </Box>
                    )}
                    {!into.length && !outOf.length && !stays.length && (
                        <Box sx={{ ...type("body-sm"), color: g.text.secondary, py: 1 }}>
                            {words.untouched}
                        </Box>
                    )}
                </Box>
            ) : (
                <>
                    <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                        {arrows.flatMap((edge) =>
                            edge.items.map((item) => (
                                <Item
                                    {...props}
                                    key={`${edge.id}-${
                                        item.kind === "action"
                                            ? item.action.actionId
                                            : item.rule.ruleId
                                    }`}
                                    edge={edge}
                                    item={item}
                                />
                            ))
                        )}
                    </Box>
                    {arrows.some((e) => e.kind === "rule") && (
                        <Box sx={{ ...quietSx, pb: 1 }}>{words.noChainAlways}</Box>
                    )}
                </>
            )}
        </Box>
    );
};
