import React, { Fragment, useMemo } from "react";
import { Box } from "@mui/joy";

import { EmojiText } from "../../../../components/ui/emoji/EmojiText";
import { ViaAppIcon } from "../../../../components/ui/misc/ViaAppIcon";
import { useTranslation } from "../../../../i18n";
import { g } from "../../../../theme/tokens";
import { AllChatProps } from "../../../../types/chat";
import { derivePreviewMediaKind, MEDIA_LABEL_KEYS } from "../../utils/common";
import { messagePreview } from "../../utils/messagePreview";
import { ruleMovePreviewText } from "../../utils/ruleMovePreview";
import { ChatPreviewLine } from "./ChatPreviewLine";

interface ChatListItemMessageProps {
    chat: AllChatProps;
    /** To tint a mention of the reader, as the message itself does. */
    myUserId?: string;
}

export const ChatListItemMessage: React.FC<ChatListItemMessageProps> = ({ chat, myUserId }) => {
    const { t } = useTranslation();

    // PUNCH LIST (v3 chatId migration): `lastReadMessageId` is `string`
    // post-flip; `messageId` is still `number`. Round-trip via
    // `Number(... || "0")` — UUID-shaped cursors NaN-compare to false
    // (no false-positive unread dot).
    const hasUnread =
        chat.latestMessage && Number(chat.lastReadMessageId || "0") < chat.latestMessage.messageId;

    // A rule's "moved a task" line is stored in English; word it for the viewer.
    const latest = chat.latestMessage;
    const ruleMove = latest?.ruleMove;
    const text = ruleMove
        ? ruleMovePreviewText(ruleMove, t.chat.ruleMoveNotice)
        : chat.latestMessageText;

    // The first two lines of the body itself (MIP-3037). A task card and a system line keep
    // their stored text (`storedPreviewOnly`).
    const fromBody = !(
        ruleMove ||
        latest?.storedPreviewOnly ||
        latest?.taskExist ||
        latest?.taskId != null
    );
    const preview = useMemo(
        () => messagePreview(fromBody ? latest?.content : undefined),
        [fromBody, latest?.content]
    );
    // A message that opens with a picture or a file keeps its label as the first line, and
    // the words under it become the second.
    const lines = preview.opensWithMedia ? [] : preview.lines;
    const under = preview.opensWithMedia ? preview.lines[0] : undefined;

    // A media-only message (GIF, image, table) stores no preview text,
    // so the row used to render blank. Label it from the body we
    // already have on `latestMessage`.
    const mediaKind = lines.length || text ? null : derivePreviewMediaKind(latest?.content);

    if (!lines.length && !under && !text && !mediaKind) {
        return null;
    }

    // The row's `secondary`: two lines at most, cut off by the row. Unread previews read as
    // text, the rest stay quiet.
    return (
        <Box
            component="span"
            sx={{
                fontWeight: hasUnread ? 500 : 400,
                color: hasUnread ? g.text.primary : "inherit",
            }}
        >
            {/* The round mark of the AI app that wrote the latest message (MIP-1570):
                purely visual and inline, so the row's button, hover and tap targets
                are untouched. It leads the line so ellipsis never cuts it off. Only
                a top-level app-made task card can be the latest message (a mirrored
                task comment is a thread reply). */}
            {chat.latestMessage?.viaApp && (
                <Box
                    component="span"
                    sx={{ display: "inline-block", marginInlineEnd: "4px", verticalAlign: "-3px" }}
                >
                    <ViaAppIcon app={chat.latestMessage.viaApp} size={14} />
                </Box>
            )}
            {lines.length > 0 ? (
                lines.map((line, i) => (
                    <Fragment key={i}>
                        {i > 0 && <br />}
                        <ChatPreviewLine line={line} myUserId={myUserId} />
                    </Fragment>
                ))
            ) : (
                <>
                    {mediaKind ? (
                        <Box component="span" sx={{ fontStyle: "italic" }}>
                            {t.chat.sidebar[MEDIA_LABEL_KEYS[mediaKind]]}
                        </Box>
                    ) : (
                        text && (
                            <bdi>
                                <EmojiText text={text} />
                            </bdi>
                        )
                    )}
                    {under && (
                        <>
                            {(mediaKind || text) && <br />}
                            <ChatPreviewLine line={under} myUserId={myUserId} />
                        </>
                    )}
                </>
            )}
        </Box>
    );
};
