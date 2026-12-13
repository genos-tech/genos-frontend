import { ReactNode, useMemo } from "react";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import PushPinRoundedIcon from "@mui/icons-material/PushPinRounded";
import { Box, IconButton } from "@mui/joy";

import { TabStrip, type TabItem } from "../../../../components/ui/feedback/TabStrip";
import { InfoTip } from "../../../../components/ui/InfoTip";
import { useTranslation } from "../../../../i18n";
import { withTasks } from "../../../../i18n/sections/tasks";
import { g } from "../../../../theme/tokens";
import type { TaskGraphViewId } from "./taskGraphViews";

export type ViewOption = {
    id: TaskGraphViewId;
    label: string;
};

type Props = {
    /** Every view that can be shown, Graph first. With fewer than two the row is not drawn. */
    views: readonly ViewOption[];
    active: TaskGraphViewId;
    onSelect: (id: TaskGraphViewId) => void;
    /** The view this person opens first. */
    defaultView: TaskGraphViewId;
    onSetDefault: (id: TaskGraphViewId) => void;
    /** Under the row, above the view: the schedule headline. Not drawn in Graph. */
    headline?: ReactNode;
    children: ReactNode;
};

/**
 * The frame the task graph's views plug into (MIP-3113): one row of views, the pin that sets
 * which view opens first beside it, the headline of the schedule views, and the active view
 * below. The row shows only when two or more views exist, so with Graph alone the diagram looks
 * as it did.
 *
 * The pin sits outside the scrolling row so a narrow screen cannot scroll it away. It is the
 * icon alone at every width (MIP-3209): the tooltip and its accessible name carry the words,
 * and a filled pin says the view in front of you already opens first.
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
    const showRow = views.length >= 2;

    // No tooltip on a tab (MIP-3180): the four names say what they are.
    const items = useMemo<TabItem[]>(
        () =>
            views.map((v) => ({
                id: v.id,
                label: v.label,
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
        [views, defaultView, text.opensFirst]
    );

    if (!showRow) return <>{children}</>;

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
                        onChange={(id) => onSelect(id as TaskGraphViewId)}
                    />
                </Box>
                <InfoTip
                    placement="bottom"
                    control={
                        <IconButton
                            aria-label={buttonLabel}
                            aria-pressed={isDefault}
                            color="neutral"
                            size="sm"
                            variant="plain"
                            sx={{ flexShrink: 0 }}
                            onClick={() => {
                                if (!isDefault) onSetDefault(active);
                            }}
                        >
                            {isDefault ? (
                                <PushPinRoundedIcon sx={{ fontSize: 18, color: g.accent.text }} />
                            ) : (
                                <PushPinOutlinedIcon
                                    sx={{ fontSize: 18, color: g.text.secondary }}
                                />
                            )}
                        </IconButton>
                    }
                    title={buttonLabel}
                />
            </Box>
            {active !== "graph" && headline}
            <Box sx={{ flex: 1, display: "flex", minHeight: 0, minWidth: 0 }}>{children}</Box>
        </Box>
    );
};
