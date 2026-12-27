/**
 * Where the boxes and arrows of a status flow go (MIP-2623). Deterministic and pure: the
 * columns come from the categories, never from following arrows, so a loop cannot move or hang
 * anything and the picture is the same on every visit. No layout library.
 *
 * The routing is written once in two abstract axes: `u` runs the way the flow goes (right on a
 * desktop, down on a phone) and `v` across it. A box's `level` is its column on a desktop and
 * its row on a phone.
 *
 * - One level apart: a curve between the facing sides.
 * - Same level, nothing between: a straight line.
 * - Same level otherwise: out into the gutter before the level, along it, and back in.
 * - Further apart, in either direction: along a lane outside all the boxes.
 */
import { textScale } from "../../../theme/tokens";
import type { FlowColumn, StatusFlow, StatusFlowEdge, StatusFlowNode } from "./buildStatusFlow";

export type FlowDirection = "across" | "down";

export type Box = { x: number; y: number; width: number; height: number };

export type PlacedEdge = {
    id: string;
    /** The SVG path, in the same coordinates as the boxes. */
    path: string;
    /** Where the label's middle goes; null where a bundled arrow's label already says it. */
    label: { x: number; y: number; width: number } | null;
    /** The arrows this label speaks for, its own first. */
    bundle: string[];
};

export type FlowLayout = {
    nodes: (Box & { id: string })[];
    edges: PlacedEdge[];
    /** The frame around Blocked and Pending, and one around each column's head. */
    waiting: Box | null;
    columns: { column: FlowColumn; x: number; y: number; width: number }[];
    bounds: Box;
};

export type LayoutOptions = {
    direction: FlowDirection;
    /** What an arrow says and how wide that is drawn. Arrows into one box saying the same
     *  thing are bundled into one line with one label. */
    labelOf: (edge: StatusFlowEdge) => { text: string; width: number };
};

export const NODE = { across: { width: 134, height: 48 }, down: { width: 120, height: 48 } };
/** The room between two columns: the widest label a desktop's arrow may have, and a margin. */
const COLUMN_GAP = 152;
export const MAX_LABEL_WIDTH = COLUMN_GAP - 12;
/** A phone's label is an icon alone. */
export const COMPACT_LABEL_WIDTH = 26;
const LABEL_HEIGHT = 22;
const LANE = { across: 28, down: 18 };
const CORNER = 10;

type Pt = { u: number; v: number };

type Item = {
    node: StatusFlowNode;
    level: number;
    /** The box in the abstract axes. */
    u: number;
    v: number;
    du: number;
    dv: number;
};

const COLUMNS: FlowColumn[] = ["arrives", "notStarted", "inProgress", "finished", "elsewhere"];
const STATUS_COLUMNS: FlowColumn[] = ["notStarted", "inProgress", "finished"];

/** The boxes of one column in order: New task first, the statuses, Waiting, Any status last. */
const ordered = (nodes: StatusFlowNode[]): StatusFlowNode[] => {
    const rank = (n: StatusFlowNode) =>
        n.kind === "newTask" ? 0 : n.kind === "anyStatus" ? 3 : n.waiting ? 2 : 1;
    return nodes
        .map((n, i) => [n, i] as const)
        .sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j)
        .map(([n]) => n);
};

/** Desktop: one level per column. */
const placeAcross = (flow: StatusFlow): Item[] => {
    const { width } = NODE.across;
    // A box and a label hold lines of text, so they grow with the browser's text size.
    const height = NODE.across.height * textScale();
    const gap = COLUMN_GAP;
    const step = height + 56;
    const items: Item[] = [];
    const place = (node: StatusFlowNode, level: number, v: number) =>
        items.push({ node, level, u: level * (width + gap), v, du: width, dv: height });
    // Where rules of other projects arrive from gets a column of its own, only when there is one.
    const shift = flow.nodes.some((n) => n.column === "arrives") ? 1 : 0;
    STATUS_COLUMNS.forEach((column, at) => {
        let v = 0;
        let before: StatusFlowNode | undefined;
        for (const node of ordered(flow.nodes.filter((n) => n.column === column))) {
            // The Waiting frame has its own title.
            if (node.waiting && before && !before.waiting) v += 24;
            place(node, at + shift, v);
            v += step;
            before = node;
        }
    });
    // A box outside the statuses sits level with the boxes its arrows touch.
    const alignedV = (id: string, ends: "source" | "target") => {
        const from = flow.edges
            .filter((e) => e[ends === "source" ? "target" : "source"] === id)
            .map((e) => items.find((i) => i.node.id === e[ends])?.v ?? 0);
        return from.length ? from.reduce((a, b) => a + b, 0) / from.length : 0;
    };
    const placeOutside = (column: FlowColumn, level: number, ends: "source" | "target") => {
        let free = 0;
        flow.nodes
            .filter((n) => n.column === column)
            .map((n) => [n, alignedV(n.id, ends)] as const)
            .sort(([, a], [, b]) => a - b)
            .forEach(([node, wanted]) => {
                const v = Math.max(free, Math.round(wanted));
                place(node, level, v);
                free = v + step;
            });
    };
    placeOutside("arrives", 0, "target");
    placeOutside("elsewhere", 3 + shift, "source");
    return items;
};

/** Phone: the columns become rows, two boxes to a row. */
const placeDown = (flow: StatusFlow): Item[] => {
    const { width } = NODE.down;
    const height = NODE.down.height * textScale();
    const across = width + 40;
    const items: Item[] = [];
    let level = 0;
    let u = 0;
    for (const column of COLUMNS) {
        const nodes = ordered(flow.nodes.filter((n) => n.column === column));
        const groups = [nodes.filter((n) => !n.waiting), nodes.filter((n) => n.waiting)];
        for (const group of groups) {
            if (group.length && group[0].waiting) u += 22;
            for (let i = 0; i < group.length; i += 2) {
                const row = group.slice(i, i + 2);
                row.forEach((node, j) => {
                    // A box alone in its row stands in the middle.
                    const v = row.length === 1 ? across / 2 : j * across;
                    items.push({ node, level, u, v, du: height, dv: width });
                });
                level += 1;
                u += height + 62;
            }
        }
    }
    return items;
};

type Side = "uStart" | "uEnd" | "vStart" | "vEnd";

type Route = {
    shape: "curve" | "straight" | "gutter" | "lane";
    from: Side;
    to: Side;
    /** The lane's side of the diagram. */
    low?: boolean;
};

const routeOf = (s: Item, t: Item, items: Item[]): Route => {
    const levels = t.level - s.level;
    if (Math.abs(levels) === 1) {
        return levels > 0
            ? { shape: "curve", from: "uEnd", to: "uStart" }
            : { shape: "curve", from: "uStart", to: "uEnd" };
    }
    if (levels === 0) {
        const [lo, hi] = s.v < t.v ? [s, t] : [t, s];
        const between = items.some((i) => i.level === s.level && i.v > lo.v && i.v < hi.v);
        if (!between) {
            return s.v < t.v
                ? { shape: "straight", from: "vEnd", to: "vStart" }
                : { shape: "straight", from: "vStart", to: "vEnd" };
        }
        return { shape: "gutter", from: "uStart", to: "uStart" };
    }
    const top = Math.max(...items.map((i) => i.v + i.dv));
    const low = s.v + s.dv / 2 + t.v + t.dv / 2 <= top;
    // Straight out of the box where nothing stands between it and the lane; else by the gutter.
    const exit = (item: Item): Side => {
        const blocked = items.some(
            (i) => i.level === item.level && (low ? i.v < item.v : i.v > item.v)
        );
        return blocked ? "uStart" : low ? "vStart" : "vEnd";
    };
    return { shape: "lane", from: exit(s), to: exit(t), low };
};

type End = { edge: string; side: Side; item: Item; group: string; toward: number };

/** Spread the arrow ends along each side of each box, so no two arrows share a point unless
 *  they are bundled. */
const portsOf = (ends: End[]): Map<string, number> => {
    const bySide = new Map<string, End[]>();
    for (const end of ends) {
        const key = `${end.item.node.id}|${end.side}`;
        bySide.set(key, [...(bySide.get(key) ?? []), end]);
    }
    const out = new Map<string, number>();
    for (const list of bySide.values()) {
        const groups = [
            ...new Set([...list].sort((a, b) => a.toward - b.toward).map((e) => e.group)),
        ];
        const first = list[0];
        const alongV = first.side === "uStart" || first.side === "uEnd";
        const length = alongV ? first.item.dv : first.item.du;
        const gap = Math.min(alongV ? 12 : 34, (length * 0.72) / Math.max(1, groups.length - 1));
        for (const end of list) {
            const at = groups.indexOf(end.group) - (groups.length - 1) / 2;
            out.set(`${end.edge}|${end.item.node.id}|${end.side}`, at * gap);
        }
    }
    return out;
};

const pointOf = (item: Item, side: Side, offset: number): Pt => {
    if (side === "uStart") return { u: item.u, v: item.v + item.dv / 2 + offset };
    if (side === "uEnd") return { u: item.u + item.du, v: item.v + item.dv / 2 + offset };
    if (side === "vStart") return { u: item.u + item.du / 2 + offset, v: item.v };
    return { u: item.u + item.du / 2 + offset, v: item.v + item.dv };
};

type Segment = { points: Pt[]; curve: boolean };

/** Points along a segment, to find room for its label. */
const samples = ({ points, curve }: Segment): Pt[] => {
    if (curve) {
        const [a, b, c, d] = points;
        return Array.from({ length: 41 }, (_, i) => {
            const t = i / 40;
            const k = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
            return {
                u: k[0] * a.u + k[1] * b.u + k[2] * c.u + k[3] * d.u,
                v: k[0] * a.v + k[1] * b.v + k[2] * c.v + k[3] * d.v,
            };
        });
    }
    const out: Pt[] = [];
    for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1];
        const b = points[i];
        const length = Math.abs(b.u - a.u) + Math.abs(b.v - a.v);
        const n = Math.max(1, Math.round(length / 6));
        for (let j = 0; j <= n; j += 1) {
            out.push({ u: a.u + ((b.u - a.u) * j) / n, v: a.v + ((b.v - a.v) * j) / n });
        }
    }
    return out;
};

const overlaps = (a: Box, b: Box) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const round = (n: number) => Math.round(n * 10) / 10;

/** An SVG path with the corners of an orthogonal line rounded. */
const pathOf = (segment: Segment, xy: (p: Pt) => { x: number; y: number }): string => {
    const p = segment.points.map(xy);
    const at = (q: { x: number; y: number }) => `${round(q.x)},${round(q.y)}`;
    if (segment.curve) return `M${at(p[0])} C${at(p[1])} ${at(p[2])} ${at(p[3])}`;
    let d = `M${at(p[0])}`;
    for (let i = 1; i < p.length - 1; i += 1) {
        const toward = (q: { x: number; y: number }) => {
            const dx = q.x - p[i].x;
            const dy = q.y - p[i].y;
            const length = Math.hypot(dx, dy) || 1;
            const r = Math.min(CORNER, length / 2);
            return { x: p[i].x + (dx / length) * r, y: p[i].y + (dy / length) * r };
        };
        d += ` L${at(toward(p[i - 1]))} Q${at(p[i])} ${at(toward(p[i + 1]))}`;
    }
    return `${d} L${at(p[p.length - 1])}`;
};

export const layoutStatusFlow = (flow: StatusFlow, options: LayoutOptions): FlowLayout => {
    const down = options.direction === "down";
    const items = down ? placeDown(flow) : placeAcross(flow);
    const byId = new Map(items.map((i) => [i.node.id, i]));
    const xy = (p: Pt) => (down ? { x: p.v, y: p.u } : { x: p.u, y: p.v });
    const boxOf = (i: Item): Box => ({
        ...xy({ u: i.u, v: i.v }),
        width: down ? i.dv : i.du,
        height: down ? i.du : i.dv,
    });

    const wired = flow.edges.flatMap((edge) => {
        const s = byId.get(edge.source);
        const t = byId.get(edge.target);
        if (!s || !t) return [];
        const label = options.labelOf(edge);
        const route = routeOf(s, t, items);
        const bundle = `${edge.kind}|${edge.target}|${label.text}|${route.to}`;
        return [{ edge, s, t, label, route, bundle }];
    });

    const ends: End[] = wired.flatMap(({ edge, s, t, route, bundle }) => [
        {
            edge: edge.id,
            side: route.from,
            item: s,
            group: edge.id,
            toward: route.from[0] === "u" ? t.v + t.u / 10000 : t.u + t.v / 10000,
        },
        {
            edge: edge.id,
            side: route.to,
            item: t,
            group: bundle,
            toward: route.to[0] === "u" ? s.v + s.u / 10000 : s.u + s.v / 10000,
        },
    ]);
    const ports = portsOf(ends);

    const vMin = Math.min(0, ...items.map((i) => i.v));
    const vMax = Math.max(0, ...items.map((i) => i.v + i.dv));
    const lanes = { low: 0, high: 0 };
    const laneOf = new Map<string, number>();
    const gutters = new Map<string, number>();

    const segments = wired.map((w) => {
        const { edge, s, t, route, bundle } = w;
        const from = pointOf(
            s,
            route.from,
            ports.get(`${edge.id}|${s.node.id}|${route.from}`) ?? 0
        );
        const to = pointOf(t, route.to, ports.get(`${edge.id}|${t.node.id}|${route.to}`) ?? 0);
        let segment: Segment;
        if (route.shape === "curve") {
            const bend = (to.u - from.u) / 2;
            segment = {
                curve: true,
                points: [from, { u: from.u + bend, v: from.v }, { u: to.u - bend, v: to.v }, to],
            };
        } else if (route.shape === "straight") {
            // The two ends are spread apart on their own sides: keep the line straight.
            const u = (from.u + to.u) / 2;
            segment = {
                curve: false,
                points: [
                    { u, v: from.v },
                    { u, v: to.v },
                ],
            };
        } else if (route.shape === "gutter") {
            // One track per bundle in each level's gutter.
            const key = `${s.level}|${bundle}`;
            if (!gutters.has(key)) {
                gutters.set(
                    key,
                    [...gutters.keys()].filter((k) => k.startsWith(`${s.level}|`)).length
                );
            }
            const u = Math.min(s.u, t.u) - (down ? 14 : 26) - (gutters.get(key) as number) * 12;
            segment = { curve: false, points: [from, { u, v: from.v }, { u, v: to.v }, to] };
        } else {
            const side = route.low ? "low" : "high";
            const key = `${side}|${bundle}`;
            if (!laneOf.has(key)) {
                lanes[side] += 1;
                laneOf.set(key, lanes[side]);
            }
            const n = laneOf.get(key) as number;
            const lane = LANE[options.direction];
            const v = route.low ? vMin - n * lane : vMax + n * lane;
            // Leaving by the gutter first goes sideways to a track before the level.
            const via = (p: Pt, which: Side): Pt[] => {
                if (which !== "uStart") return [p, { u: p.u, v }];
                const u = p.u - (down ? 12 : 22) - (n % 4) * (down ? 5 : 7);
                return [p, { u, v: p.v }, { u, v }];
            };
            segment = {
                curve: false,
                points: [...via(from, route.from), ...via(to, route.to).reverse()],
            };
        }
        return { ...w, segment };
    });

    const boxes = items.map(boxOf);
    const labels: Box[] = [];
    const labelled = new Map<string, { x: number; y: number; width: number }>();
    const byBundle = new Map<string, string[]>();
    for (const w of segments) {
        byBundle.set(w.bundle, [...(byBundle.get(w.bundle) ?? []), w.edge.id]);
    }
    for (const w of segments) {
        if (labelled.has(w.bundle)) continue;
        const points = samples(w.segment).map(xy);
        const { width } = w.label;
        const boxAt = (p: { x: number; y: number }): Box => ({
            x: p.x - width / 2,
            y: p.y - (LABEL_HEIGHT * textScale()) / 2,
            width,
            height: LABEL_HEIGHT * textScale(),
        });
        const free = (p: { x: number; y: number }) => {
            const box = boxAt(p);
            return !boxes.some((b) => overlaps(box, b)) && !labels.some((b) => overlaps(box, b));
        };
        // From the middle outwards, then nudged to either side of the line.
        const middle = Math.floor(points.length / 2);
        const outward = points
            .map((_, i) => middle + (i % 2 ? (i + 1) / 2 : -i / 2))
            .filter((i) => i >= 0 && i < points.length)
            .map((i) => points[i]);
        const nudged = [-24, 24, -48, 48].flatMap((d) =>
            outward.map((p) => ({ x: p.x, y: p.y + d / (down ? 2 : 1) }))
        );
        const at = outward.find(free) ?? nudged.find(free) ?? points[middle];
        labels.push(boxAt(at));
        labelled.set(w.bundle, { x: round(at.x), y: round(at.y), width });
    }

    const seen = new Set<string>();
    const edges: PlacedEdge[] = segments.map((w) => {
        const first = !seen.has(w.bundle);
        seen.add(w.bundle);
        const bundle = byBundle.get(w.bundle) as string[];
        return {
            id: w.edge.id,
            path: pathOf(w.segment, xy),
            label: first ? (labelled.get(w.bundle) ?? null) : null,
            bundle: [w.edge.id, ...bundle.filter((id) => id !== w.edge.id)],
        };
    });

    const around = (list: Box[]): Box => {
        const x = Math.min(...list.map((b) => b.x));
        const y = Math.min(...list.map((b) => b.y));
        return {
            x,
            y,
            width: Math.max(...list.map((b) => b.x + b.width)) - x,
            height: Math.max(...list.map((b) => b.y + b.height)) - y,
        };
    };

    const waitingItems = items.filter((i) => i.node.waiting).map(boxOf);
    const waiting = waitingItems.length
        ? (() => {
              const b = around(waitingItems);
              const pad = down ? 8 : 14;
              const caption = 22 * textScale();
              return {
                  x: b.x - pad,
                  y: b.y - caption,
                  width: b.width + pad * 2,
                  height: b.height + caption + pad,
              };
          })()
        : null;

    // Column heads: a desktop's only, above everything.
    const route = segments.flatMap((w) => w.segment.points.map(xy));
    const everything: Box[] = [
        ...boxes,
        ...labels,
        ...(waiting ? [waiting] : []),
        ...route.map((p) => ({ ...p, width: 0, height: 0 })),
    ];
    const inner = everything.length ? around(everything) : { x: 0, y: 0, width: 0, height: 0 };
    const columns = down
        ? []
        : COLUMNS.flatMap((column) => {
              const first = items.find((i) => i.node.column === column);
              return first
                  ? [{ column, x: first.u, y: inner.y - 30, width: NODE.across.width }]
                  : [];
          });
    const bounds = columns.length
        ? around([inner, ...columns.map((c) => ({ ...c, height: 18 }))])
        : inner;

    return {
        nodes: items.map((i) => ({ id: i.node.id, ...boxOf(i) })),
        edges,
        waiting,
        columns,
        bounds,
    };
};
