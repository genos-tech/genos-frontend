import { useLayoutEffect, useState } from "react";

/** The width inside an element (without its scrollbar), followed as it changes. A callback ref,
 *  so a box that is replaced (the empty state and back) is followed too. */
export const useWidth = () => {
    const [el, ref] = useState<HTMLDivElement | null>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        if (!el) return;
        setWidth(el.clientWidth);
        if (typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
    }, [el]);
    return { el, ref, width };
};
