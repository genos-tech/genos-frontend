// "AI app": the `@` row of a task comment that asks the writer's own AI apps (MIP-4336).
//
// It is an ordinary `mention` node with a fixed id no person has, so an app that predates it draws a
// plain "@AI app" chip. The server files the ask; nothing here does.
import { DefaultReactSuggestionItem } from "@blocknote/react";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import { Box } from "@mui/joy";

import { getMessages, useTranslation } from "../../i18n";
import { g } from "../../theme/tokens";
import { MENTION_ICONS } from "./mentionIcons";
import { MentionIconDisc, MentionMenuRow } from "./mentionMenuRow";

export const AI_APP_MENTION_ID = "00000000-0000-4000-a000-0000000000a1";
/** What the chip stores, whatever the writer's language: every reader without it sees this. */
export const AI_APP_STORED_NAME = "AI app";

const AI_PALETTE = { bg: g.accent.subtle, bgHover: g.accent.subtle, text: g.accent.text };

/** The chip, in the reader's language. Not a person: it opens no profile. */
export const AiAppChip = () => {
    const { t } = useTranslation();
    return (
        <Box
            component="span"
            data-testid="mention-ai-app"
            sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.25,
                px: 0.75,
                borderRadius: "4px",
                bgcolor: g.accent.subtle,
                color: g.accent.text,
                fontWeight: 600,
                verticalAlign: "baseline",
            }}
        >
            <AutoAwesomeRoundedIcon aria-hidden sx={{ fontSize: "0.9em" }} />
            <bdi>@{t.common.editor.aiAppName}</bdi>
        </Box>
    );
};

export const aiAppMentionItem = (editor: {
    insertInlineContent: (content: any) => void;
}): DefaultReactSuggestionItem => {
    const copy = getMessages().common.editor;
    return {
        title: copy.aiAppName,
        aliases: ["ai", AI_APP_STORED_NAME],
        onItemClick: () => {
            editor.insertInlineContent([
                {
                    type: "mention",
                    props: { userId: AI_APP_MENTION_ID, userName: AI_APP_STORED_NAME },
                },
                " ",
            ]);
        },
        icon: (
            <MentionMenuRow
                label={copy.aiAppName}
                subtitle={copy.aiAppHint}
                trigger="@"
                identity={
                    <MentionIconDisc icon={MENTION_ICONS.ai} palette={AI_PALETTE} shape="circle" />
                }
            />
        ),
    };
};
