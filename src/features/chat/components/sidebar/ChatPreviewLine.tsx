import React from "react";
import { Box } from "@mui/joy";

import { CustomEmojiImg } from "../../../../components/editors/CustomEmojiImg";
import {
    CHAT_PALETTE,
    GROUP_PALETTE,
    MentionPalette,
    NOTE_PALETTE,
    PROJECT_PALETTE,
    TASK_PALETTE,
    USER_OTHER_PALETTE,
    USER_SELF_PALETTE,
} from "../../../../components/editors/mentionPalettes";
import { useResolvedUserName } from "../../../../components/ui/avatars/AvatarContext";
import { EmojiText } from "../../../../components/ui/emoji/EmojiText";
import { g } from "../../../../theme/tokens";
import { PreviewLine, PreviewPart } from "../../utils/messagePreview";

/*
 * The chat list's preview of one line (MIP-3037). Links, mentions and references look as they do
 * in the message and are NOT clickable: the row is one button that opens the chat.
 */

const REF_PALETTES = {
    task: TASK_PALETTE,
    note: NOTE_PALETTE,
    chat: CHAT_PALETTE,
    project: PROJECT_PALETTE,
} as const;

const mentionSx = (palette: MentionPalette) => ({
    color: palette.text,
    backgroundColor: palette.bg,
    borderRadius: g.radius.sm,
    fontWeight: 500,
    paddingInline: "3px",
});

const Mention = ({
    userId,
    userName,
    mine,
}: {
    userId: string;
    userName: string;
    mine: boolean;
}) => {
    const name = useResolvedUserName(userId, userName);
    return (
        <Box component="span" sx={mentionSx(mine ? USER_SELF_PALETTE : USER_OTHER_PALETTE)}>
            @{name}
        </Box>
    );
};

const Part = ({ part, myUserId }: { part: PreviewPart; myUserId?: string }) => {
    switch (part.kind) {
        case "text":
            return <EmojiText text={part.text} />;
        case "link":
            return (
                <Box
                    component="span"
                    data-preview="link"
                    sx={{ color: g.link.default, textDecoration: "underline" }}
                >
                    {part.text}
                </Box>
            );
        case "mention":
            return (
                <Mention
                    mine={!!myUserId && part.userId === myUserId}
                    userId={part.userId}
                    userName={part.userName}
                />
            );
        case "group":
            return (
                <Box component="span" sx={mentionSx(GROUP_PALETTE)}>
                    @{part.name}
                </Box>
            );
        case "ref":
            return (
                <Box
                    component="span"
                    data-preview={part.entity}
                    sx={{
                        color: REF_PALETTES[part.entity].text,
                        fontWeight: 500,
                        textDecoration: "underline",
                        textDecorationColor: REF_PALETTES[part.entity].bgHover,
                        textUnderlineOffset: "2px",
                    }}
                >
                    #{part.label}
                </Box>
            );
        case "emoji":
            return <CustomEmojiImg name={part.name} size={14} url={part.url} />;
    }
};

export const ChatPreviewLine: React.FC<{ line: PreviewLine; myUserId?: string }> = ({
    line,
    myUserId,
}) => (
    // Its own direction: an English line in an Arabic UI keeps its order. Not `g-bidi-island`:
    // in RTL that makes an inline-block, whose lines the row's two-line cut cannot count.
    <bdi>
        {line.map((part, i) => (
            <Part key={i} myUserId={myUserId} part={part} />
        ))}
    </bdi>
);
