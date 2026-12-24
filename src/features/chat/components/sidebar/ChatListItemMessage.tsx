import React, { Fragment, useMemo } from "react";
import { Box } from "@mui/joy";

import { EmojiText } from "../../../../components/ui/emoji/EmojiText";
import { AiMark } from "../../../../components/ui/misc/AiMark";
import { ViaAppIcon } from "../../../../components/ui/misc/ViaAppIcon";
import { fmt, useTranslation } from "../../../../i18n";
import { withSafety } from "../../../../i18n/sections/safety";
import { g } from "../../../../theme/tokens";
import { AllChatProps } from "../../../../types/chat";
import { useFoldedPeople } from "../../../safety/fold/useFoldedPeople";
import { appDraftKey, useAppDraft } from "../../appDrafts/appDraftStore";
import { draftPreview } from "../../appDrafts/draftText";
import { derivePreviewMediaKind, getFirstLine, MEDIA_LABEL_KEYS } from "../../utils/common";
import { messagePreview } from "../../utils/messagePreview";
import { ruleMovePreviewText } from "../../utils/ruleMovePreview";
import { ChatPreviewLine } from "./ChatPreviewLine";

interface ChatListItemMessageProps {
    chat: AllChatProps;
    /** To tint a mention of the reader, as the message itself does. */
    myUserId?: string;
}

export const ChatListItemMessage: React.FC<ChatListItemMessageProps> = ({ chat, myUserId }) => {
    const { t } = useTranslation(withSafety);
    const { safety } = t;
    const isFolded = useFoldedPeople();
    // A connected app's draft waiting for this chat takes the preview's place (MIP-3521).
    const appDraft = useAppDraft(appDraftKey(String(chat.chatId)));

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
    // A message that opens with a picture or a file is named on the first line, and its words
    // go under it. The stored text names it only when it is that block's own label: a sender
    // that stored the words themselves would show them twice.
    const { media } = preview;
    const under = media ? preview.lines[0] : undefined;
    const label = under && text !== getFirstLine(media) ? "" : text;

    // A media-only message (GIF, image, table) stores no preview text,
    // so the row used to render blank. Label it from the body we
    // already have on `latestMessage`.
    const mediaKind =
        label || (!media && preview.lines.length) ? null : derivePreviewMediaKind(latest?.content);

    // Nothing to name what it opens with (a diagram): its words are the preview.
    const lines = !media || (!label && !mediaKind) ? preview.lines : [];
    const second = lines.length ? undefined : under;

    if (appDraft) {
        return (
            <Box component="span" sx={{ color: "inherit" }}>
                <Box component="span" sx={{ color: g.accent.text, fontWeight: 600 }}>
                    {t.chat.appDraft.rowLabel}
                </Box>{" "}
                <bdi>{draftPreview(appDraft.body).replace(/\n+/g, " ")}</bdi>
            </Box>
        );
    }

    // The chat folds it, so the list does not say it either (a direct message: as in the chat).
    if (
        latest &&
        chat.chatType !== 1 &&
        latest.taskId == null &&
        isFolded(latest.sender?.userId, latest.fromBlocked)
    ) {
        return (
            <Box component="span" sx={{ fontStyle: "italic" }}>
                {fmt(safety.fold.preview, { name: latest.sender.userName })}
            </Box>
        );
    }

    if (!lines.length && !second && !label && !mediaKind) {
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
            {/* The plain "AI" mark (MIP-3517): any latest message AI wrote, in the same place. */}
            {chat.latestMessage?.viaAi && (
                <Box
                    component="span"
                    sx={{ display: "inline-block", marginInlineEnd: "4px", verticalAlign: "-3px" }}
                >
                    <AiMark inList />
                </Box>
            )}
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
                        label && (
                            <bdi>
                                <EmojiText text={label} />
                            </bdi>
                        )
                    )}
                    {second && (
                        <>
                            {(mediaKind || label) && <br />}
                            <ChatPreviewLine line={second} myUserId={myUserId} />
                        </>
                    )}
                </>
            )}
        </Box>
    );
};
