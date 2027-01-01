import { Box } from "@mui/joy";
import { useColorScheme } from "@mui/joy/styles";

import { usePersonalGMTags } from "../../../../hooks/common/personalGMTagsState";
import { g } from "../../../../theme/tokens";
import { AllChatProps } from "../../../../types/chat";

/**
 * The user's personal tag chips on one GM row. Renders nothing until
 * the store has loaded AND the chat carries at least one tag.
 *
 * Rendered by `ChatListItemTitle` on the name row, right after the name
 * (MIP-4180): a tagged row is no taller than any other. Up to 2 chips and
 * a "+N" chip whose title names every tag. The chips give way before the
 * name does.
 */

const MAX_ROW_CHIPS = 2;

export const ChatListItemTags = ({ chat }: { chat: AllChatProps }) => {
    const { mode } = useColorScheme();
    const isDark = mode === "dark";
    const { loaded, tags, assignmentsByChannelId } = usePersonalGMTags();

    if (chat.chatType !== 2 || !loaded) return null;
    const ids = assignmentsByChannelId[chat.chatId];
    if (!ids || ids.length === 0) return null;

    const byId = new Map(tags.map((t) => [t.tagId, t]));
    const rowTags = ids
        .map((id) => byId.get(id))
        .filter((t): t is NonNullable<typeof t> => t !== undefined);
    if (rowTags.length === 0) return null;

    const shown = rowTags.slice(0, MAX_ROW_CHIPS);
    const overflow = rowTags.length - shown.length;

    return (
        <Box
            sx={{
                alignItems: "center",
                display: "flex",
                flexShrink: 3,
                gap: 0.5,
                minWidth: 0,
                overflow: "hidden",
            }}
        >
            {shown.map((tag) => (
                <Box
                    key={tag.tagId}
                    sx={{
                        alignItems: "center",
                        background: isDark ? `${tag.color}20` : `${tag.color}18`,
                        border: "1px solid",
                        borderColor: `${tag.color}35`,
                        borderRadius: "4px",
                        color: tag.color,
                        display: "block",
                        fontSize: "0.6rem",
                        fontWeight: 600,
                        height: 16,
                        letterSpacing: "0.02em",
                        lineHeight: "14px",
                        maxWidth: 80,
                        minWidth: 28,
                        overflow: "hidden",
                        px: 0.75,
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }}
                >
                    <bdi>{tag.name}</bdi>
                </Box>
            ))}
            {overflow > 0 && (
                <Box
                    title={rowTags.map((tag) => tag.name).join(", ")}
                    sx={{
                        alignItems: "center",
                        border: "1px solid",
                        borderColor: g.border.default,
                        borderRadius: g.radius.xs,
                        color: g.text.tertiary,
                        display: "inline-flex",
                        flexShrink: 0,
                        fontSize: "0.6rem",
                        fontWeight: 600,
                        height: 16,
                        lineHeight: 1,
                        px: 0.75,
                        whiteSpace: "nowrap",
                    }}
                >
                    +{overflow}
                </Box>
            )}
        </Box>
    );
};
