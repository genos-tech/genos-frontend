import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import { Box, Button } from "@mui/joy";

import { invisibleHitAreaSx } from "../../../components/ui/touchTargets";
import { fmt, useTranslation } from "../../../i18n";
import { withSafety } from "../../../i18n/sections/safety";
import { g, type } from "../../../theme/tokens";

type Props = {
    name: string;
    /** Messages in the run; none for a comment, which stands alone. */
    messages?: number;
    open: boolean;
    onToggle: (open: boolean) => void;
    /** A comment is a card among cards: a dashed one, and only "Hide" is left once it is open. */
    card?: boolean;
};

/** One quiet line in place of what a blocked person said, with "Show". */
export const FoldedLine = ({ name, messages, open, onToggle, card = false }: Props) => {
    const { t } = useTranslation(withSafety);
    const f = t.safety.fold;
    const bare = card && open;
    const text = !messages
        ? fmt(f.comment, { name })
        : messages === 1
          ? fmt(f.messageOne, { name })
          : fmt(f.messageMany, { count: messages, name });
    return (
        <Box
            data-testid="folded-line"
            sx={{
                ...type("body-sm"),
                alignItems: "center",
                color: g.text.secondary,
                display: "flex",
                gap: 1,
                minWidth: 0,
                px: card && !open ? 1.5 : 1,
                py: 0.25,
                ...(card &&
                    !open && {
                        border: "1px dashed",
                        borderColor: g.border.default,
                        borderRadius: "md",
                        my: 0.5,
                        py: 0.75,
                    }),
                ...(bare && { justifyContent: "flex-end", py: 0 }),
            }}
        >
            {!bare && (
                <>
                    <BlockRoundedIcon sx={{ flexShrink: 0, fontSize: 16 }} aria-hidden />
                    <Box component="span" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
                        {text}
                    </Box>
                </>
            )}
            <Button
                aria-expanded={open}
                aria-label={`${open ? f.hide : f.show}: ${text}`}
                color="neutral"
                size="sm"
                sx={{ flexShrink: 0, minHeight: 28, px: 1, ...invisibleHitAreaSx() }}
                variant="plain"
                onClick={(event) => {
                    event.stopPropagation();
                    onToggle(!open);
                }}
            >
                {open ? f.hide : f.show}
            </Button>
        </Box>
    );
};
