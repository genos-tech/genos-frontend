/**
 * The comment box on a note or a task's text saves what was typed (MIP-3778).
 *
 * It saves on Enter and Cmd/Ctrl+Enter, and its "#" and "@" menus opened inside a word: "PR#12"
 * picked a task in place of "#12" and saved nothing.
 *
 * The real editor, comment box, menus and BlockNote's floating composer.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act } from "react";
import { BlockNoteSchema } from "@blocknote/core";
import { CommentsExtension, DefaultThreadStoreAuth } from "@blocknote/core/comments";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { TextSelection } from "@tiptap/pm/state";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CommentsWithMentions } from "../components/editors/sub/CommentEditorWithMentions";
import { HashMentionData, HashMentionDataProvider } from "../context/HashMentionDataContext";

vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));
// The member row's picture needs the app's avatar store.
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));

const createThread = vi.fn(async (_thread: any) => ({}) as any);
const threadStore = {
    auth: new DefaultThreadStoreAuth("me", "editor"),
    createThread,
    getThreads: () => new Map(),
    subscribe: () => () => {},
} as any;

const hashData: HashMentionData = {
    tasks: [
        {
            id: "7",
            projectId: 1,
            displayId: "MIP-12",
            title: "Fix login",
        } as unknown as HashMentionData["tasks"][number],
    ],
    notes: [],
    chats: [],
    allChats: [],
    projects: [],
    todoGroups: [],
    myself: null,
    refresh: () => {},
};

const ann = { userId: "ann", userName: "Ann", userEmail: "ann@example.com" } as any;

let note: any;

const Note = () => {
    note = useCreateBlockNote({
        schema: BlockNoteSchema.create() as any,
        initialContent: [{ type: "paragraph", content: "words" }],
        extensions: [CommentsExtension({ threadStore, resolveUsers: async () => [] })],
    });
    return (
        <HashMentionDataProvider value={hashData}>
            <BlockNoteView comments={false} editor={note}>
                <CommentsWithMentions
                    host={{ kind: "note", noteType: 3, noteId: 9 }}
                    myselfUserId="me"
                    teamMemberProfiles={{}}
                    teamMembers={[ann]}
                />
            </BlockNoteView>
        </HashMentionDataProvider>
    );
};

beforeAll(() => {
    // What the floating composer and the emoji picker measure with, which jsdom lacks.
    const orig = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
        const rect = orig.call(this);
        (rect as unknown as { toJSON: () => unknown }).toJSON = () => rect;
        return rect;
    };
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
    Range.prototype.getBoundingClientRect = () => new DOMRect();
    Element.prototype.scrollTo = () => {};
    Element.prototype.scrollIntoView = () => {};
    const Observer = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
    vi.stubGlobal("ResizeObserver", Observer);
    vi.stubGlobal("IntersectionObserver", Observer);
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 40)));

/** Opens a new comment on the note's first word and returns its box. */
const openCommentBox = async () => {
    render(<Note />);
    await settle();
    await act(async () => {
        const view = note.prosemirrorView;
        note.focus();
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3, 8)));
        note.getExtension(CommentsExtension).startPendingComment();
    });
    await settle();
    const box = [...document.querySelectorAll<HTMLElement>(".bn-editor")].at(-1) as any;
    expect(box).not.toBe(note.domElement);
    await act(async () => box.editor.view.focus());
    return box;
};

const type = async (box: any, text: string) => {
    const view = box.editor.view;
    for (const ch of text) {
        await act(async () => {
            const { from, to } = view.state.selection;
            const insert = () => view.state.tr.insertText(ch, from, to);
            const handled = view.someProp("handleTextInput", (f: any) =>
                f(view, from, to, ch, insert)
            );
            if (!handled) view.dispatch(insert());
        });
        await settle();
    }
};

const press = async (box: HTMLElement, init: KeyboardEventInit) => {
    await act(async () => {
        box.dispatchEvent(
            new KeyboardEvent("keydown", {
                key: "Enter",
                bubbles: true,
                cancelable: true,
                ...init,
            })
        );
    });
    await settle();
};

const savedText = () => createThread.mock.calls[0]?.[0].initialComment.body[0].content[0].text;
const menuItems = () =>
    [...document.querySelectorAll(".bn-suggestion-menu [role=option]")].map(
        (el) => el.textContent
    );

beforeEach(() => createThread.mockClear());
afterEach(() => cleanup());

describe("the comment box on a note (MIP-3778)", () => {
    it.each(["see PR#12", "write to bob@example.com"])(
        "saves as typed with Ctrl+Enter: %s",
        async (message) => {
            const box = await openCommentBox();
            await type(box, message);

            await press(box, { ctrlKey: true });

            expect(createThread).toHaveBeenCalledTimes(1);
            expect(savedText()).toBe(message);
        }
    );

    it.each([
        ["#12", "MIP-12"],
        ["see @ann", "Ann"],
        ["これは#12", "MIP-12"],
    ])("still opens the menu: %s", async (text, listed) => {
        const box = await openCommentBox();
        await type(box, text);
        await waitFor(() => expect(menuItems().join(" ")).toContain(listed));
    });
});
