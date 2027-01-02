import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { CommentsExtension, type CommentData } from "@blocknote/core/comments";
import { BlockNoteView, components as mantineComponents } from "@blocknote/mantine";
import {
    ComponentsContext,
    EmojiPickerController,
    FloatingComposerController,
    FloatingThreadController,
    FormattingToolbar,
    FormattingToolbarController,
    SuggestionMenuController,
    useBlockNoteContext,
    useExtension,
    useThreads,
    type ComponentProps,
    type Components,
} from "@blocknote/react";

import { useMentionGroupsContext } from "../../../context/MentionGroupsContext";
import { useCommentFilterLine } from "../../../features/safety/filterLine/commentFilter";
import { FilterLineView } from "../../../features/safety/filterLine/FilterLine";
import { FoldedLine } from "../../../features/safety/fold/FoldedLine";
import { useFoldedPeople } from "../../../features/safety/fold/useFoldedPeople";
import { useReportMenuItems } from "../../../features/safety/useReportMenuItem";
import { useCommentAiAskSupported } from "../../../features/tasks/hooks/useCommentAiAsks";
import { UserProps } from "../../../types/admin";
import { filterAndRankSuggestionItems } from "../../../utils/suggestionRanking";
import { aiAppMentionItem } from "../aiAppMention";
import { genosToolbarItems } from "../genos/genosToolbarItems";
import { HashSuggestionMenuController } from "../HashMention";
import { MentionMenuItems, MentionSuggestionMenu } from "../Mention";
import { opensOutsideAWord } from "../opensOutsideAWord";
import { CommentAiAskLine, CommentAiAsksProvider } from "./commentAiAsks";
import { COMMENT_CARD_UI_OPTIONS } from "./commentCardPlacement";
import { ThreadsSidebarErrorBoundary } from "./ThreadsSidebarErrorBoundary";
import { useCommentAuthor } from "./useCommentAuthor";

/**
 * The `@`-menu needs the member list, member profiles, and the current
 * user id. Those come from `useTEM` / `myself` PROPS in each editor (there's
 * no team-members React context), so the editor supplies them here and the
 * (module-constant) `CommentEditorWithMentions` reads them from context —
 * keeping that component stable so the comment editor never remounts.
 */
type CommentMentionData = {
    teamMemberProfiles: Record<string, UserProps>;
    teamMembers: UserProps[];
    myselfUserId: string;
    host: CommentedDocument;
};

/** Which document the comments belong to, as the server names it. */
export type CommentedDocument =
    | { kind: "note"; noteType: number; noteId: number }
    | { kind: "task"; taskId: number };

const CommentMentionDataContext = createContext<CommentMentionData | null>(null);

// Reproduces the stock comment formatting toolbar: the default formatting
// toolbar items minus the block nest/unnest buttons (which make no sense in a
// flat, paragraph-only comment). Identical to mantine's internal `xe`.
const commentFormattingToolbar = () => (
    <FormattingToolbar blockTypeSelectItems={[]}>
        {genosToolbarItems([]).filter(
            (item) => item.key !== "nestBlockButton" && item.key !== "unnestBlockButton"
        )}
    </FormattingToolbar>
);

type CommentEditorProps = {
    className?: string;
    autoFocus?: boolean;
    editable: boolean;
    editor: any;
    onFocus?: () => void;
    onBlur?: () => void;
};

/**
 * Drop-in replacement for mantine's default `Comments.Editor`. Faithfully
 * reproduces its `<BlockNoteView>` (same disabled sub-UIs, same theme sourced
 * from `useBlockNoteContext`, same formatting toolbar) and ADDS the `@` and
 * `#` suggestion controllers as children.
 *
 * Module-level and stable: BlockNote reads this from the components context by
 * identity, so recreating it per render would remount the comment editor and
 * drop focus/caret mid-typing. It reads the mention data from context instead
 * of props for the same reason.
 *
 * The suggestion controllers bind to whichever editor `<BlockNoteView>`
 * provides via context — here, the COMMENT editor passed as `editor` — so they
 * insert into the comment, not the parent document. The comment editor has no
 * CommentsExtension, so there's no recursion.
 */
const CommentEditorWithMentions = (props: CommentEditorProps) => {
    const { className, autoFocus, editable, editor, onFocus, onBlur } = props;
    const blockNoteContext = useBlockNoteContext();
    const mentionData = useContext(CommentMentionDataContext);
    const { mentionGroups } = useMentionGroupsContext();
    const filter = useCommentFilterLine(editor, editable);
    const host = mentionData?.host ?? null;
    const offerAiApp = useCommentAiAskSupported(host, editable);

    return (
        // The same shape with and without the line, so the editor is never remounted.
        <>
            <BlockNoteView
                autoFocus={autoFocus}
                className={className}
                editable={editable}
                editor={editor}
                // Ours is mounted below: BlockNote's own also opens inside "10:30".
                emojiPicker={false}
                filePanel={false}
                formattingToolbar={false}
                sideMenu={false}
                slashMenu={false}
                tableHandles={false}
                theme={blockNoteContext?.colorSchemePreference}
                onBlur={onBlur}
                onChange={filter.onChange}
                onFocus={onFocus}
            >
                <FormattingToolbarController formattingToolbar={commentFormattingToolbar} />
                {/* `@` mentions — only while the comment is editable (the
                read-only display of committed comments passes editable=false).
                Needs the member data the editor provided via context. */}
                {editable && mentionData && (
                    <SuggestionMenuController
                        shouldOpen={opensOutsideAWord}
                        suggestionMenuComponent={MentionSuggestionMenu}
                        triggerCharacter={"@"}
                        getItems={async (query) => [
                            ...(offerAiApp
                                ? filterAndRankSuggestionItems(
                                      [aiAppMentionItem(editor, host?.kind)],
                                      query
                                  )
                                : []),
                            ...filterAndRankSuggestionItems(
                                MentionMenuItems(
                                    mentionData.teamMemberProfiles,
                                    editor,
                                    mentionData.teamMembers,
                                    mentionData.myselfUserId,
                                    mentionGroups
                                ),
                                query
                            ),
                        ]}
                    />
                )}
                {/* `#` hash mentions — self-sufficient (reads its own context). */}
                {editable && (
                    <HashSuggestionMenuController editor={editor} shouldOpen={opensOutsideAWord} />
                )}
                {editable && (
                    <EmojiPickerController shouldOpen={opensOutsideAWord} triggerCharacter={":"} />
                )}
            </BlockNoteView>
            {/* Under the text, above Save. */}
            {filter.line && <FilterLineView line={filter.line} />}
        </>
    );
};

/**
 * "Report comment…", last in the menu of a comment somebody else wrote. BlockNote draws that menu
 * itself and only for what the reader may edit or delete, so our patch of it asks this hook for one
 * more item (`patches/@blocknote+react+0.57.0.patch`).
 */
const useGenosMenuItem = (comment: CommentData) => {
    const mentionData = useContext(CommentMentionDataContext);
    const author = useCommentAuthor(comment.userId);
    const host = mentionData?.host;
    const [item] = useReportMenuItems(
        !host || !comment.body || comment.userId === mentionData.myselfUserId
            ? null
            : {
                  subject: "comment",
                  item:
                      host.kind === "note"
                          ? {
                                kind: "note_comment",
                                noteType: host.noteType,
                                noteId: host.noteId,
                                commentId: comment.id,
                            }
                          : {
                                kind: "task_body_comment",
                                taskId: host.taskId,
                                commentId: comment.id,
                            },
                  person: author ? { userId: author.id, userName: author.username } : undefined,
                  quote: { tsSent: comment.createdAt.toISOString(), body: comment.body },
              }
    );
    return item;
};

/** BlockNote's comment, with our line under one that asks an AI app. `genosComment` comes from our
 *  patch of it; the line that says who resolved a thread has none. */
const Comment = (props: ComponentProps["Comments"]["Comment"]) => {
    const { genosComment, ...rest } = props as typeof props & { genosComment?: CommentData };
    const Plain = mantineComponents.Comments.Comment;
    return (
        <>
            <Plain {...rest} />
            {genosComment && <CommentAiAskLine commentId={genosComment.id} />}
        </>
    );
};

/** A comment in a document: that of a person the reader blocks is one line until they open it. */
const FoldableComment = (props: ComponentProps["Comments"]["Comment"]) => {
    const isFolded = useFoldedPeople();
    const [open, setOpen] = useState(false);
    const author = props.authorInfo === "loading" ? null : props.authorInfo;
    // `showActions` is false only on the line that says who resolved the thread.
    if (!author || props.showActions === false || !isFolded(author.id))
        return <Comment {...props} />;
    return (
        <div>
            <FoldedLine name={author.username} open={open} card onToggle={setOpen} />
            {open && <Comment {...props} />}
        </div>
    );
};

// The components override: identical to mantine's own `components` object
// (the very value its `BlockNoteView` provides), with only a blocked person's comment folded, the leaf
// `Comments.Editor` swapped and our menu item added. Module-constant so the provider value below never
// changes identity — a changing value would remount the comment editors.
const COMMENTS_WITH_MENTIONS = {
    ...mantineComponents.Comments,
    Comment: FoldableComment,
    Editor: CommentEditorWithMentions,
    useGenosMenuItem,
};
const COMMENTS_COMPONENTS_WITH_MENTIONS: Components = {
    ...mantineComponents,
    Comments: COMMENTS_WITH_MENTIONS,
};

/**
 * Warms BlockNote's comment `UserStore` with every user referenced by the
 * current threads (comment authors + whoever resolved a thread) whenever the
 * thread set changes. Renders nothing.
 *
 * BlockNote's floating card reads these users *synchronously during render* and
 * THROWS if a `resolvedBy` user isn't cached yet ("their data could not be
 * found"). Pre-loading here means the users are resolved before any card
 * renders, so that throw never fires. This is the pre-warm the deleted
 * `ThreadsSidebarWithPreload` used to do for the docked sidebar; the floating
 * card needs it just the same. The `ThreadsSidebarErrorBoundary` around the
 * controller is the backstop for whatever slips through (e.g. a thread that
 * arrives and is opened in the same tick); this preloader is what keeps that
 * backstop from being exercised in the first place.
 */
const CommentsUserPreloader = () => {
    const comments = useExtension(CommentsExtension);
    const threads = useThreads();

    useEffect(() => {
        const userIds = new Set<string>();
        threads.forEach((thread) => {
            if (thread.resolvedBy) {
                userIds.add(thread.resolvedBy);
            }
            thread.comments.forEach((comment) => userIds.add(comment.userId));
        });
        if (userIds.size === 0) {
            return;
        }
        // `resolveUsers` never rejects (it falls back to an "unknown user"), so
        // this settles for every id; guard anyway so a store-level failure
        // can't surface as an unhandled rejection.
        void comments.userStore.loadUsers(Array.from(userIds)).catch(() => {});
    }, [threads, comments]);

    return null;
};

type CommentsWithMentionsProps = CommentMentionData;

/**
 * Renders the comment surfaces (new-comment composer + floating thread popup)
 * with `@`/`#` mentions enabled. Drops in where the four editors previously
 * rendered `<FloatingComposerController />` + `<FloatingThreadController />`.
 *
 * Provides the mention data (for the `@` menu) and the components override (for
 * the custom leaf editor) to the stock BlockNote comment controllers.
 */
export const CommentsWithMentions = (props: CommentsWithMentionsProps) => {
    const { teamMemberProfiles, teamMembers, myselfUserId, host } = props;

    // Memoized so the provider value only changes when the underlying member
    // data does (e.g. the 60s profile refresh) — a change re-renders the
    // comment editors' consumers but never remounts them.
    const mentionData = useMemo<CommentMentionData>(
        () => ({ teamMemberProfiles, teamMembers, myselfUserId, host }),
        [teamMemberProfiles, teamMembers, myselfUserId, host]
    );

    return (
        <CommentMentionDataContext.Provider value={mentionData}>
            <ComponentsContext.Provider value={COMMENTS_COMPONENTS_WITH_MENTIONS}>
                <CommentAiAsksProvider target={host}>
                    <CommentsUserPreloader />
                    <FloatingComposerController floatingUIOptions={COMMENT_CARD_UI_OPTIONS} />
                    <ThreadsSidebarErrorBoundary>
                        <FloatingThreadController floatingUIOptions={COMMENT_CARD_UI_OPTIONS} />
                    </ThreadsSidebarErrorBoundary>
                </CommentAiAsksProvider>
            </ComponentsContext.Provider>
        </CommentMentionDataContext.Provider>
    );
};
