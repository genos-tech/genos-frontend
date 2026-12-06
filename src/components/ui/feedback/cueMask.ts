/** The fade on the edge of a sideways-scrolling strip that still has more beyond it. */
export const CUE_W = 24;
export const cueMask = ({
    start,
    end,
    rtl,
}: {
    start: boolean;
    end: boolean;
    rtl: boolean;
}): string => {
    const edge = (on: boolean, at: "from" | "to") =>
        on
            ? at === "from"
                ? `transparent 0, black ${CUE_W}px`
                : `black calc(100% - ${CUE_W}px), transparent 100%`
            : at === "from"
              ? "black 0"
              : "black 100%";
    return `linear-gradient(to ${rtl ? "left" : "right"}, ${edge(start, "from")}, ${edge(end, "to")})`;
};
