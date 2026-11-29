import type { QuickStartCopy } from "../copy/quickStart";

/**
 * Connect, set up, work: which part happens in Claude Code and which in Genos. Two drawings of the
 * same thing, a wide one (stages across, the two places as rows) and a phone one (stages down, the
 * two places as columns); `kit/lp.css` shows one. The text is one line list per box because SVG
 * text does not wrap: keep the lines as short as the copy file says.
 */

type Box = { x: number; y: number; w: number; h: number; lines: string[]; genos: boolean };

function BoxNode({ box, size }: { box: Box; size: number }) {
    const { x, y, w, h, lines, genos } = box;
    const step = size * 1.5;
    const top = y + h / 2 - ((lines.length - 1) * step) / 2;
    return (
        <g className={genos ? "lp-qs-d__box lp-qs-d__box--genos" : "lp-qs-d__box"}>
            <rect height={h} rx={10} width={w} x={x} y={y} />
            {lines.map((line, i) => (
                <text
                    key={line}
                    dominantBaseline="central"
                    fontSize={size}
                    textAnchor="middle"
                    x={x + w / 2}
                    y={top + i * step}
                >
                    {line}
                </text>
            ))}
        </g>
    );
}

/** A line with an arrow head at its end; `both` adds one at the start. */
function Arrow({
    x1,
    y1,
    x2,
    y2,
    back = false,
}: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    back?: boolean;
}) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const head = (x: number, y: number, dx: number, dy: number) =>
        `M${x} ${y} L${x - dx * 8 + dy * 5} ${y - dy * 8 - dx * 5} L${x - dx * 8 - dy * 5} ${y - dy * 8 + dx * 5} Z`;
    return (
        <g className="lp-qs-d__arrow">
            <line x1={x1} x2={x2} y1={y1} y2={y2} />
            <path d={back ? head(x1, y1, -ux, -uy) : head(x2, y2, ux, uy)} />
        </g>
    );
}

export function QuickStartDiagram({ d }: { d: QuickStartCopy["diagram"] }) {
    // Wide: three columns under a stage name, Claude Code on top, Genos below.
    const W = 1000;
    const col = 268;
    const gap = 37;
    const left = 106;
    const colX = (i: number) => left + i * (col + gap);
    const boxH = 76;
    const topY = 52;
    const lowY = 196;

    // Narrow: three rows, Claude Code on the left, Genos on the right.
    const NW = 360;
    const rowH = 124;
    const nBox = 158;
    const nGap = NW - nBox * 2;

    return (
        <figure aria-label={d.label} className="lp-qs-d" role="img">
            <svg className="lp-qs-d__wide" viewBox={`0 0 ${W} 292`} aria-hidden>
                <rect
                    className="lp-qs-d__lane"
                    height={108}
                    rx={14}
                    width={W}
                    x={0}
                    y={topY - 16}
                />
                <rect
                    className="lp-qs-d__lane lp-qs-d__lane--genos"
                    height={108}
                    rx={14}
                    width={W}
                    x={0}
                    y={lowY - 16}
                />
                {d.lanes.map((lane, i) => (
                    <text
                        key={lane}
                        className="lp-qs-d__label"
                        dominantBaseline="central"
                        fontSize={14}
                        x={14}
                        y={(i === 0 ? topY : lowY) + boxH / 2 - (lane.includes(" ") ? 9 : 0)}
                    >
                        {lane.split(" ").length > 1
                            ? [
                                  lane.slice(0, lane.lastIndexOf(" ")),
                                  lane.slice(lane.lastIndexOf(" ") + 1),
                              ].map((part, j) => (
                                  <tspan key={part} dy={j === 0 ? 0 : 19} x={14}>
                                      {part}
                                  </tspan>
                              ))
                            : lane}
                    </text>
                ))}
                {d.stages.map((stage, i) => {
                    const x = colX(i);
                    return (
                        <g key={stage.name}>
                            <text
                                className="lp-qs-d__stage"
                                fontSize={17}
                                textAnchor="middle"
                                x={x + col / 2}
                                y={22}
                            >
                                {`${i + 1}. ${stage.name}`}
                            </text>
                            <Arrow
                                back={i === 1}
                                x1={x + col / 2}
                                x2={x + col / 2}
                                y1={topY + boxH + 4}
                                y2={lowY - 4}
                            />
                            <BoxNode
                                size={16}
                                box={{
                                    x,
                                    y: topY,
                                    w: col,
                                    h: boxH,
                                    lines: stage.claude,
                                    genos: false,
                                }}
                            />
                            <BoxNode
                                size={16}
                                box={{
                                    x,
                                    y: lowY,
                                    w: col,
                                    h: boxH,
                                    lines: stage.genos,
                                    genos: true,
                                }}
                            />
                        </g>
                    );
                })}
            </svg>
            <svg className="lp-qs-d__narrow" viewBox={`0 0 ${NW} ${30 + rowH * 3}`} aria-hidden>
                {d.lanes.map((lane, i) => (
                    <text
                        key={lane}
                        className="lp-qs-d__label"
                        fontSize={13}
                        textAnchor="middle"
                        x={i === 0 ? nBox / 2 : NW - nBox / 2}
                        y={14}
                    >
                        {lane}
                    </text>
                ))}
                {d.stages.map((stage, i) => {
                    const y = 30 + i * rowH;
                    const boxY = y + 30;
                    return (
                        <g key={stage.name}>
                            <text className="lp-qs-d__stage" fontSize={15} x={2} y={y + 20}>
                                {`${i + 1}. ${stage.name}`}
                            </text>
                            <Arrow
                                back={i === 1}
                                x1={nBox + 4}
                                x2={nBox + nGap - 4}
                                y1={boxY + 33}
                                y2={boxY + 33}
                            />
                            <BoxNode
                                size={13}
                                box={{
                                    x: 0.5,
                                    y: boxY,
                                    w: nBox - 1,
                                    h: 66,
                                    lines: stage.claude,
                                    genos: false,
                                }}
                            />
                            <BoxNode
                                size={13}
                                box={{
                                    x: NW - nBox + 0.5,
                                    y: boxY,
                                    w: nBox - 1,
                                    h: 66,
                                    lines: stage.genos,
                                    genos: true,
                                }}
                            />
                        </g>
                    );
                })}
            </svg>
        </figure>
    );
}
