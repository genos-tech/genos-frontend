// "AI app": the `@` row of a task comment that asks the writer's own AI apps (MIP-4336). The
// server files the ask; nothing here does.
import { DefaultReactSuggestionItem } from "@blocknote/react";

import { getMessages } from "../../i18n";
import { g } from "../../theme/tokens";
import { AI_APP_MENTION_ID, AI_APP_STORED_NAME } from "./aiAppId";
import { MENTION_ICONS } from "./mentionIcons";
import { MentionIconDisc, MentionMenuRow } from "./mentionMenuRow";

const AI_PALETTE = { bg: g.accent.subtle, bgHover: g.accent.subtle, text: g.accent.text };

export const aiAppMentionItem = (
    editor: { insertInlineContent: (content: never) => void },
    /** Where it is typed, when that is not a task's comment. */
    on: "task" | "note" | "chat" = "task"
): DefaultReactSuggestionItem => {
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
            ] as never);
        },
        icon: (
            <MentionMenuRow
                label={copy.aiAppName}
                trigger="@"
                identity={
                    <MentionIconDisc icon={MENTION_ICONS.ai} palette={AI_PALETTE} shape="circle" />
                }
                subtitle={
                    { task: copy.aiAppHint, note: copy.aiAppHintNote, chat: copy.aiAppHintChat }[
                        on
                    ]
                }
            />
        ),
    };
};
