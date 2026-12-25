import type { ThreadStore } from "@blocknote/core/comments";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import { Badge, IconButton } from "@mui/joy";

import { useTranslation } from "../../../i18n";
import { AppTooltip } from "../../ui/AppTooltip";
import { useOpenThreadCount } from "./useOpenThreadCount";

// ─────────────────────────────────────────────────────────────────────────
// The "show comments" button that re-appears at the top-right of the note
// editors. It toggles the custom `CommentsSidebar`.
//
// Lives OUTSIDE `<BlockNoteView>` (in the editor's absolute-positioned
// affordance cluster), so it can't use the comment React hooks. It instead
// subscribes to the `ThreadStore` directly — the same store the sidebar reads —
// to show a live count badge of the open (unresolved) threads.
// ─────────────────────────────────────────────────────────────────────────

type CommentsSidebarToggleProps = {
    open: boolean;
    onToggle: () => void;
    threadStore: ThreadStore;
};

export const CommentsSidebarToggle = ({
    open,
    onToggle,
    threadStore,
}: CommentsSidebarToggleProps) => {
    const { t } = useTranslation();
    const openCount = useOpenThreadCount(threadStore);
    const label = open ? t.common.editor.hideComments : t.common.editor.showComments;

    return (
        <AppTooltip placement="bottom-end" title={label}>
            <Badge
                badgeContent={open ? 0 : openCount}
                color="primary"
                max={99}
                size="sm"
                variant="solid"
            >
                <IconButton
                    aria-label={label}
                    aria-pressed={open}
                    color={open ? "primary" : "neutral"}
                    size="sm"
                    variant={open ? "soft" : "plain"}
                    onClick={onToggle}
                >
                    <ChatBubbleOutlineRoundedIcon />
                </IconButton>
            </Badge>
        </AppTooltip>
    );
};
