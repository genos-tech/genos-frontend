import { filterSuggestionItems } from "@blocknote/core";
import { SuggestionMenuController } from "@blocknote/react";

import { useOptionalAccessToken } from "../../../context/authState";
import { chatAiAsksSupported } from "../../../features/chat/services/chatAiAsks";
import { UserProps } from "../../../types/admin";
import { filterAndRankSuggestionItems } from "../../../utils/suggestionRanking";
import { aiAppMentionItem } from "../aiAppMention";
import { getEmojiSuggestionItems } from "../EmojiSuggestion";
import { HashSuggestionMenuController } from "../HashMention";
import { MentionMenuItems, MentionSuggestionMenu } from "../Mention";
import { opensOutsideAWord } from "../opensOutsideAWord";
import { genosSlashItems, SlashPreset } from "./genosSlashItems";

// The editors hand these helpers the editor they built, whose type depends on the schema; the
// helpers themselves take it loosely (`MentionMenuItems`, `HashSuggestionMenuController`).
type AnyEditor = Parameters<typeof genosSlashItems>[1];

/** What the `@` menu lists. A function, so an editor can hand over refs (chat composers read
 *  the latest values without re-creating anything) or plain props (documents). */
export type MentionSources = {
    teamMemberProfiles: Record<string, UserProps>;
    teamMembers: UserProps[];
    myselfUserId: string;
    mentionGroups: Parameters<typeof MentionMenuItems>[4];
    /** Put "AI app" first: a task comment's box, on a server that takes asks (MIP-4336). */
    offerAiApp?: boolean;
    /** A chat's message box: put "AI app" first when that chat's server takes asks (MIP-4344). */
    aiAppChatId?: string;
};

type GenosSuggestionMenusProps = {
    editor: AnyEditor;
    getMentionSources: () => MentionSources;
    /** Omit for a surface with no `/` menu. */
    slash?: {
        preset: SlashPreset;
        setShowGifPicker: (value: boolean) => void;
        /** Adds "Google Meet link" to the menu (the chat box). */
        onMeetLink?: () => void;
    };
};

/**
 * The four suggestion menus every Genos editor mounts: `@` people and groups, `#` tasks /
 * notes / chats / projects, `/` blocks, `:` emoji. Place it inside the `BlockNoteView`
 * (or its `BlockNoteViewEditor`). Cheap to re-render: BlockNote subscribes the controllers
 * itself, and nothing here holds state.
 *
 * In a message box (`chat`, and the scheduled message's `message`) no menu opens inside a word:
 * there a menu takes the send key. In a document each still does.
 */
export const GenosSuggestionMenus = ({
    editor,
    getMentionSources,
    slash,
}: GenosSuggestionMenusProps) => {
    const accessToken = useOptionalAccessToken();
    const shouldOpen =
        slash?.preset === "chat" || slash?.preset === "message" ? opensOutsideAWord : undefined;
    return (
        <>
            {/* "#" mentions: tasks / notes / GM chats / projects */}
            <HashSuggestionMenuController editor={editor} shouldOpen={shouldOpen} />
            <SuggestionMenuController
                shouldOpen={shouldOpen}
                suggestionMenuComponent={MentionSuggestionMenu}
                triggerCharacter={"@"}
                getItems={async (query) => {
                    const s = getMentionSources();
                    const people = filterAndRankSuggestionItems(
                        MentionMenuItems(
                            s.teamMemberProfiles,
                            editor,
                            s.teamMembers,
                            s.myselfUserId,
                            s.mentionGroups
                        ),
                        query
                    );
                    const offer = s.aiAppChatId
                        ? await chatAiAsksSupported(accessToken, s.aiAppChatId)
                        : s.offerAiApp;
                    const ai = offer
                        ? filterAndRankSuggestionItems(
                              [aiAppMentionItem(editor, s.aiAppChatId ? "chat" : "task")],
                              query
                          )
                        : [];
                    return [...ai, ...people];
                }}
            />
            {slash && (
                <SuggestionMenuController
                    shouldOpen={shouldOpen}
                    triggerCharacter={"/"}
                    // Replaces the default slash items with ours. The built-in menu must be off
                    // on the view (`slashMenu={false}`) or BOTH render on "/".
                    getItems={async (query) =>
                        filterSuggestionItems(
                            genosSlashItems(
                                slash.preset,
                                editor,
                                slash.setShowGifPicker,
                                slash.onMeetLink
                            ),
                            query
                        )
                    }
                />
            )}
            <SuggestionMenuController
                getItems={async (query) => getEmojiSuggestionItems(editor, query)}
                minQueryLength={2}
                // In every box, a document too: there Enter would pick an emoji for the minutes
                // of "10:30" (MIP-3775).
                shouldOpen={opensOutsideAWord}
                triggerCharacter={":"}
            />
        </>
    );
};
