/**
 * Per-row hover toolbar for `MessagesPaneV3`.
 *
 * Lifts the action buttons (react / thread-reply / flag / copy-link /
 * edit / delete) out of the always-on inline strip and into a hover-
 * gated panel. The legacy `MainChatPane` shows actions only on bubble
 * hover so they don't crowd the message list; this brings v3 to UX
 * parity without changing the underlying interactions.
 *
 * Visibility contract:
 *   - Hidden by default.
 *   - Shown when `isHovered` (caller's onMouseEnter/Leave on the row)
 *     OR `forceShow` (caller passes true when the emoji popover is open
 *     so dismissing hover doesn't yank the popover anchor)
 *     OR the row's long-press opened it (touch devices have no hover
 *     signal — `MessageRow` wires `useLongPress` into `visible` and
 *     dismisses on any touch outside the row, mirroring the legacy
 *     MessageBubble behavior).
 *
 * On coarse pointers the buttons render at tap-target size — the
 * hover-sized 2px-padding buttons are precise-pointer furniture.
 *
 * Owner-gating: `isMine` controls whether the edit/delete buttons
 * render. The channelService also enforces ownership on the server,
 * so this is purely UX hygiene (don't show actions that would 403).
 */

import { AppTooltip } from "../../../components/ui/AppTooltip";
import { useTranslation } from "../../../i18n";
import { g, rem } from "../../../theme/tokens";

export interface MessageRowHoverToolbarProps {
    messageId: string;
    /** Visible when true (caller computes from hover + popover state). */
    visible: boolean;
    /** Toggle viewer flag on this message. */
    onFlag: () => void;
    isFlagged: boolean;
    /** Open the emoji popover (caller owns the popover; this just opens it). */
    onReact: () => void;
    /** Thread reply. Hidden when undefined (used by the thread panel and
     *  for thread-reply messages that can't open further nested threads). */
    onReply?: () => void;
    replyCount: number;
    /** Copy a deep link to this message to the clipboard. */
    onCopyLink: () => void;
    /** Edit + delete are gated on `isMine` — only the sender (and the
     *  channel owner on the server) can edit/delete. */
    isMine: boolean;
    onEdit: () => void;
    onDelete: () => void;
}

// Static per session: pointer coarseness doesn't change out from under
// a running page, and reading it once keeps BTN_STYLE a plain constant.
const IS_COARSE_POINTER =
    typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;

const BTN_STYLE: React.CSSProperties = {
    fontSize: IS_COARSE_POINTER ? rem(14) : rem(11),
    padding: IS_COARSE_POINTER ? "6px 10px" : "2px 6px",
    // Tokens, not `#ddd` / `#fff`: those drew white buttons on the dark surface (MIP-1202).
    border: `1px solid ${g.border.default}`,
    borderRadius: 4,
    background: g.surface.raised,
    color: g.text.primary,
    cursor: "pointer",
};

export function MessageRowHoverToolbar({
    messageId,
    visible,
    onFlag,
    isFlagged,
    onReact,
    onReply,
    replyCount,
    onCopyLink,
    isMine,
    onEdit,
    onDelete,
}: MessageRowHoverToolbarProps) {
    const { t } = useTranslation();
    return (
        <span
            data-testid={`message-row-toolbar-${messageId}`}
            data-toolbar-visible={visible ? "true" : "false"}
            style={{
                marginLeft: "auto",
                display: "flex",
                gap: 4,
                // `opacity + pointer-events` rather than display:none so
                // the hover state stays steady — toggling display would
                // re-layout the row and cause a flicker as the toolbar
                // appears / disappears.
                opacity: visible ? 1 : 0,
                pointerEvents: visible ? "auto" : "none",
                transition: "opacity 0.12s ease-out",
            }}
        >
            <AppTooltip
                title={
                    isFlagged
                        ? t.chat.channel.messageActions.unflagMessage
                        : t.chat.channel.messageActions.flagMessage
                }
            >
                <button
                    data-testid={`message-row-flag-${messageId}`}
                    style={{ ...BTN_STYLE, opacity: isFlagged ? 1 : 0.55 }}
                    type="button"
                    onClick={onFlag}
                >
                    ⭐
                </button>
            </AppTooltip>
            <AppTooltip title={t.chat.channel.messageActions.addReaction}>
                <button
                    data-testid={`message-row-react-${messageId}`}
                    style={BTN_STYLE}
                    type="button"
                    onClick={onReact}
                >
                    🙂+
                </button>
            </AppTooltip>
            {onReply && (
                <AppTooltip title={t.chat.channel.messageActions.replyInThread}>
                    <button
                        data-testid={`message-row-thread-${messageId}`}
                        style={BTN_STYLE}
                        type="button"
                        onClick={onReply}
                    >
                        💬{replyCount > 0 ? ` ${replyCount}` : ""}
                    </button>
                </AppTooltip>
            )}
            <AppTooltip title={t.chat.channel.messageActions.copyLink}>
                <button
                    data-testid={`message-row-copy-link-${messageId}`}
                    style={BTN_STYLE}
                    type="button"
                    onClick={onCopyLink}
                >
                    🔗
                </button>
            </AppTooltip>
            {isMine && (
                <>
                    <AppTooltip title={t.chat.channel.messageActions.edit}>
                        <button
                            data-testid={`message-row-edit-${messageId}`}
                            style={BTN_STYLE}
                            type="button"
                            onClick={onEdit}
                        >
                            ✏️
                        </button>
                    </AppTooltip>
                    <AppTooltip title={t.chat.channel.messageActions.delete}>
                        <button
                            data-testid={`message-row-delete-${messageId}`}
                            style={BTN_STYLE}
                            type="button"
                            onClick={onDelete}
                        >
                            🗑️
                        </button>
                    </AppTooltip>
                </>
            )}
        </span>
    );
}
