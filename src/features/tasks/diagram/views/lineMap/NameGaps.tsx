import { LABEL_LINE_PX, labelWidth } from "../../utils/lineMapGeometry";

/** A name on the map: its centre, its text's baseline and its words. */
export type NameAt = { key: number; x: number; y: number; text: string };

/**
 * A mask that leaves a gap in whatever uses it where a name stands, so no link, due-date line or
 * Today line runs through the letters (MIP-3155). The shading behind the map stays whole.
 */
export const NameGaps = ({
    id,
    width,
    height,
    names,
}: {
    id: string;
    width: number;
    height: number;
    names: readonly NameAt[];
}) => (
    <mask height={height} id={id} maskUnits="userSpaceOnUse" width={width} x={0} y={0}>
        {/* In a mask, white keeps and black cuts out: not theme colours. */}
        <rect fill="white" height={height} width={width} />
        {names.map((n) => (
            <rect
                key={n.key}
                data-gap={n.key}
                fill="black"
                height={LABEL_LINE_PX}
                rx={3}
                width={labelWidth(n.text)}
                x={n.x - labelWidth(n.text) / 2}
                y={n.y - 11}
            />
        ))}
    </mask>
);
