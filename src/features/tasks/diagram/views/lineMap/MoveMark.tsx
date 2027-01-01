import { useLayoutEffect, useRef } from "react";

import { g, textScale } from "../../../../../theme/tokens";
import { AXIS_HEIGHT, labelWidth } from "../../utils/lineMapGeometry";

type Props = {
    /** The radius of a dot. */
    r: number;
    /** Where the dot is held, the day it will land on, and the day it came from. */
    x: number;
    landX: number;
    fromX: number;
    y: number;
    date: string;
    width: number;
    height: number;
};

/**
 * What shows while a dot moves: the ring and the line up to the dates mark the day it lands on
 * and step from day to day; the dot itself and its date stay with the pointer.
 */
export const MoveMark = ({ r, x, landX, fromX, y, date, width, height }: Props) => {
    const w = labelWidth(date) + 12;
    const chip = useRef<SVGGElement | null>(null);
    // The date is kept inside what is scrolled into view.
    useLayoutEffect(() => {
        const el = chip.current;
        const map = el?.ownerSVGElement?.getBoundingClientRect();
        const view = el
            ?.closest("[data-linemap-scroll], [data-project-map-scroll]")
            ?.getBoundingClientRect();
        // In the map's layout units: it is drawn `textScale()` times as large.
        const zoom = textScale();
        const left = map && view && view.width > 0 ? (view.left - map.left) / zoom : 0;
        const right = map && view && view.width > 0 ? left + view.width / zoom : width;
        const half = w / 2 + 2;
        const mid = Math.max(left + half, Math.min(x, right - half));
        el?.setAttribute("transform", `translate(${mid} ${y})`);
    });
    return (
        <g pointerEvents="none">
            <line
                stroke={g.accent.solid}
                strokeWidth={1.5}
                x1={landX}
                x2={landX}
                y1={AXIS_HEIGHT - 2}
                y2={height}
            />
            {landX !== fromX && (
                <circle
                    cx={fromX}
                    cy={y}
                    fill="none"
                    r={r}
                    stroke={g.text.tertiary}
                    strokeDasharray="2 2"
                    strokeWidth={1.5}
                />
            )}
            <circle
                cx={landX}
                cy={y}
                data-testid="line-map-landing"
                fill={g.accent.solid}
                fillOpacity={0.16}
                r={r + 5}
                stroke={g.accent.solid}
                strokeWidth={2}
            />
            <g ref={chip}>
                <rect
                    fill={g.surface.raised}
                    height={22}
                    rx={6}
                    stroke={g.accent.solid}
                    width={w}
                    x={-w / 2}
                    y={-39}
                />
                <text
                    data-testid="line-map-move"
                    fill={g.text.primary}
                    fontSize={11.5}
                    fontWeight={600}
                    textAnchor="middle"
                    y={-24}
                >
                    {date}
                </text>
            </g>
        </g>
    );
};
