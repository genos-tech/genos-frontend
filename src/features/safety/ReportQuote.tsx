import { Box } from "@mui/joy";

import { EmojiText } from "../../components/ui/emoji/EmojiText";
import { g, type } from "../../theme/tokens";

type Props = { author?: string; time?: string; text: string };

/** What was reported, quoted: who, when, and the first lines of the text. */
export const ReportQuote = ({ author, time, text }: Props) => (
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
        {text !== "" && (
            <Box
                dir="auto"
                sx={{
                    ...type("body-sm"),
                    color: g.text.primary,
                    overflowWrap: "anywhere",
                    display: "-webkit-box",
                    WebkitBoxOrient: "vertical",
                    WebkitLineClamp: "3",
                    overflow: "hidden",
                }}
            >
                <EmojiText text={text} />
            </Box>
        )}
    </Box>
);
