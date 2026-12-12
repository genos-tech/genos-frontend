import { ReactNode, useMemo } from "react";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import PushPinRoundedIcon from "@mui/icons-material/PushPinRounded";
import { Box, Button } from "@mui/joy";

import { TabStrip, type TabItem } from "../../../../components/ui/feedback/TabStrip";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { fmt, useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g } from "../../../../theme/tokens";
import type { TaskGraphViewId } from "./taskGraphViews";

export type ViewOption = {
    id: TaskGraphViewId;
    label: string;
    /** What the view shows, where it differs from the task graph's words. */
    hint?: string;
};

type Props = {
    /** Every view that can be shown, Graph first. With fewer than two the row is not drawn. */
    views: readonly ViewOption[];
    active: TaskGraphViewId;
    onSelect: (id: TaskGraphViewId) => void;
    /** The person's "Open this first" view. */
    defaultView: TaskGraphViewId;
    onSetDefault: (id: TaskGraphViewId) => void;
    /** Under the row, above the view: the schedule headline. Not drawn in Graph. */
    headline?: ReactNode;
    children: ReactNode;
};

/**
 * The frame the task graph's views plug into (MIP-3113): one row of views, "Open this first"
 * beside it, the headline of the schedule views, and the active view below. The row shows only
 * when two or more views exist, so with Graph alone the diagram looks as it did.
 *
 * "Open this first" sits outside the scrolling row so a narrow screen cannot scroll it away.
 * Pressing it moves the pin at once; on a phone it is the pin alone, with its name for
 * assistive tech.
 */
export const TaskGraphViewFrame = ({
    views,
    active,
    onSelect,
    defaultView,
    onSetDefault,
    headline,
    children,
}: Props) => {
    const { t } = useTranslation(withTasks);
    const text = t.tasks.diagram.views;
    const tips = t.tasks.diagram.tips;
    const showRow = views.length >= 2;

    const items = useMemo<TabItem[]>(
        () =>
            views.map((v) => ({
                id: v.id,
                label: v.label,
                // What the view shows, and on the pinned one what the pin means.
                title:
                    v.hint ??
                    {
                        graph: tips.viewGraph,
                        runway: tips.viewRunway,
                        lineMap: tips.viewLineMap,
                        workload: tips.viewWorkload,
                    }[v.id],
                hint: v.id === defaultView ? text.opensFirst : undefined,
                badge:
                    v.id === defaultView ? (
                        <Box
                            aria-label={text.opensFirst}
                            component="span"
                            role="img"
                            sx={{ display: "inline-flex", color: g.accent.text }}
                        >
                            <PushPinRoundedIcon sx={{ fontSize: 12 }} />
                        </Box>
                    ) : undefined,
            })),
        [views, defaultView, text.opensFirst, tips]
    );

    if (!showRow) return <>{children}</>;

    const activeLabel = views.find((v) => v.id === active)?.label ?? "";
    const isDefault = active === defaultView;
    const buttonLabel = isDefault ? text.opensFirst : text.openFirst;

    return (
        <Box sx={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, minWidth: 0 }}>
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    px: 2.5,
                    flexShrink: 0,
                    borderBottom: `1px solid ${g.border.subtle}`,
                }}
            >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <TabStrip
                        ariaLabel={text.ariaLabel}
                        baseline={false}
                        size="sm"
                        tabs={items}
                        value={active}
                        appHints
                        onChange={(id) => onSelect(id as TaskGraphViewId)}
                    />
                </Box>
                <InfoTip
                    placement="bottom"
                    control={
                        <Button
                            aria-label={buttonLabel}
                            aria-pressed={isDefault}
                            color="neutral"
                            size="sm"
                            variant="plain"
                            startDecorator={
                                isDefault ? (
                                    <PushPinRoundedIcon
                                        sx={{ fontSize: 16, color: g.accent.text }}
                                    />
                                ) : (
                                    <PushPinOutlinedIcon sx={{ fontSize: 16 }} />
                                )
                            }
                            sx={{
                                flexShrink: 0,
                                color: isDefault ? g.text.primary : g.text.secondary,
                                // The words go on a phone: the pin and its name stay.
                                "--Button-gap": { xs: "0px", sm: "0.5rem" },
                                px: { xs: 1, sm: 1.25 },
                            }}
                            onClick={() => {
                                if (!isDefault) onSetDefault(active);
                            }}
                        >
                            <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                                {buttonLabel}
                            </Box>
                        </Button>
                    }
                    title={fmt(isDefault ? text.opensFirstHint : text.openFirstHint, {
                        view: activeLabel,
                    })}
                />
            </Box>
            {active !== "graph" && headline}
            <Box sx={{ flex: 1, display: "flex", minHeight: 0, minWidth: 0 }}>{children}</Box>
        </Box>
    );
};
