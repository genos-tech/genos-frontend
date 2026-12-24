import { useLayoutEffect, useRef, useState } from "react";
import { Box, Button } from "@mui/joy";

import { EmojiText } from "../../components/ui/emoji/EmojiText";
import { invisibleHitAreaSx } from "../../components/ui/touchTargets";
import { g, type } from "../../theme/tokens";

type Props = {
    author?: string;
    time?: string;
    text: string;
    /** For the person who has to judge it: a button that opens the rest, when there is more. */
    moreLabel?: string;
};

/** What was reported, quoted: who, when, and the first lines of the text. */
export const ReportQuote = ({ author, time, text, moreLabel }: Props) => (
    <Box
        data-testid="report-quote"
        sx={{
            borderInlineStart: "3px solid",
            borderColor: g.border.strong,
            borderRadius: g.radius.sm,
            bgcolor: g.bg.subtle,
            px: 1.25,
            py: 0.75,
            minWidth: 0,
        }}
    >
        {(author || time) && (
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, minWidth: 0 }}>
                {author && (
                    <Box
                        component="span"
                        dir="auto"
                        sx={{
                            ...type("body-xs"),
                            fontWeight: 600,
                            color: g.text.primary,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {author}
                    </Box>
                )}
                {time && (
                    <Box
                        component="span"
                        sx={{ ...type("body-xs"), color: g.text.secondary, flexShrink: 0 }}
                    >
                        {time}
                    </Box>
                )}
            </Box>
        )}
        {text !== "" && <Words moreLabel={moreLabel} text={text} />}
    </Box>
);

const Words = ({ text, moreLabel }: Pick<Props, "text" | "moreLabel">) => {
    const ref = useRef<HTMLElement>(null);
    const [cut, setCut] = useState(false);
    const [all, setAll] = useState(false);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || !moreLabel) return;
        const measure = () => setCut(el.scrollHeight > el.clientHeight + 1);
        measure();
        // Turning the phone or opening a side panel changes how much fits.
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [text, moreLabel]);
    return (
        <>
            <Box
                ref={ref}
                dir="auto"
                tabIndex={all ? -1 : undefined}
                sx={{
                    ...type("body-sm"),
                    color: g.text.primary,
                    outline: "none",
                    overflowWrap: "anywhere",
                    whiteSpace: "pre-line",
                    ...(!all && {
                        display: "-webkit-box",
                        WebkitBoxOrient: "vertical",
                        WebkitLineClamp: "3",
                        overflow: "hidden",
                    }),
                }}
            >
                <EmojiText text={text} />
            </Box>
            {cut && !all && (
                <Button
                    color="neutral"
                    size="sm"
                    sx={{ minHeight: 28, mt: 0.25, px: 1, ...invisibleHitAreaSx() }}
                    variant="plain"
                    onClick={() => {
                        setAll(true);
                        // The button goes away: leave the keyboard at the words it opened.
                        requestAnimationFrame(() => ref.current?.focus());
                    }}
                >
                    {moreLabel}
                </Button>
            )}
        </>
    );
};
