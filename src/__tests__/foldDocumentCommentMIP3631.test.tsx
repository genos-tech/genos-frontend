/**
 * A blocked person's comment in a note or a task's text is one line until it is opened (MIP-3631).
 */
import { en } from "@blocknote/core/locales";
import { BlockNoteContext, useComponentsContext } from "@blocknote/react";
import { MantineProvider } from "@mantine/core";
import { CssVarsProvider } from "@mui/joy/styles";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { CommentsWithMentions } from "../components/editors/sub/CommentEditorWithMentions";
import { setSafetySwitch } from "./helpers/safetySwitch";

vi.mock("../features/safety/blockStore", () => ({
    useBlockList: () => ({ status: "ready", people: blocked }),
}));
const blocked = new Map([["u-2", {}]]);
// The thread card needs a live editor. In its place: the comment it would draw.
vi.mock("@blocknote/react", async (original) => {
    const Card = () => {
        const { Comment } = useComponentsContext()!.Comments;
        const comment = (id: string, username: string, words: string) => (
            <Comment authorInfo={{ avatarUrl: "", id, username }} edited={false} timeString="9:32">
                {words}
            </Comment>
        );
        return (
            <>
                {comment("u-2", "Viktor Hale", "the words")}
                {comment("u-3", "Alice Chen", "fine words")}
                <Comment
                    authorInfo={{ avatarUrl: "", id: "u-2", username: "Viktor Hale" }}
                    edited={false}
                    showActions={false}
                    timeString="9:40"
                >
                    Marked as resolved
                </Comment>
            </>
        );
    };
    return {
        ...(await original<object>()),
        FloatingComposerController: () => null,
        FloatingThreadController: Card,
        useExtension: () => ({ userStore: { loadUsers: async () => {} } }),
        useThreads: () => new Map(),
    };
});

// Mantine reads its words from the editor in this context.
const context = { editor: { dictionary: en } } as unknown as React.ContextType<
    typeof BlockNoteContext
>;
const renderCard = () =>
    render(
        <MantineProvider>
            <CssVarsProvider>
                <BlockNoteContext.Provider value={context}>
                    <CommentsWithMentions
                        host={{ kind: "note", noteType: 3, noteId: 9 }}
                        myselfUserId="u-1"
                        teamMemberProfiles={{}}
                        teamMembers={[]}
                    />
                </BlockNoteContext.Provider>
            </CssVarsProvider>
        </MantineProvider>
    );

beforeEach(() => setSafetySwitch(true));
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

it("folds the comment of a blocked person only, and gives it back", () => {
    renderCard();
    expect(screen.queryByText("the words")).toBeNull();
    expect(screen.getByText("fine words")).toBeTruthy();
    // Not something they said.
    expect(screen.getByText("Marked as resolved")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show: Comment from Viktor Hale" }));
    expect(screen.getByText("the words")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide: Comment from Viktor Hale" }));
    expect(screen.queryByText("the words")).toBeNull();
});

it("changes nothing while the switch is off", () => {
    setSafetySwitch(false);
    renderCard();
    expect(screen.getByText("the words")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
});
