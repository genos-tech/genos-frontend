import { rulerDay, type Ruler } from "../../utils/lineMapGeometry";
import type { DragTrack } from "./useDotMove";

/** The ruler of days over a row of the narrow map, laid so that `day` is under the finger. */
export const rulerTrack = (
    surface: HTMLElement,
    day: number,
    clientX: number,
    rtl: boolean,
    setRuler: (ruler: Ruler) => void
): DragTrack => {
    const box = () => surface.getBoundingClientRect();
    let now: Ruler = { day, x: clientX - box().left, width: box().width, slid: 0 };
    setRuler(now);
    return {
        dayAt: (at) => (surface.isConnected ? rulerDay(now, at - box().left, rtl) : null),
        view: () => {
            const { left, right, width } = box();
            return width > 0 ? { left, right } : { left: -Infinity, right: Infinity };
        },
        scrollBy: (px) => {
            now = { ...now, slid: now.slid + px };
            setRuler(now);
        },
    };
};
