/**
 * The comment box on a note or a task's text keeps a time as typed (MIP-3766).
 *
 * It had BlockNote's own emoji picker, which opens on every ":": "10:30" then Enter or
 * Cmd/Ctrl+Enter put an emoji in place of "30" and saved nothing.
 *
 * The real editor, comment box and BlockNote's floating composer, typed into as ProseMirror
 * reports typing.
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

vi.mock("../components/editors/HashMention", () => ({
    HashSuggestionMenuController: () => null,
}));

const createThread = vi.fn(async (_thread: any) => ({}) as any);
const threadStore = {
    auth: new DefaultThreadStoreAuth("me", "editor"),
    createThread,
    getThreads: () => new Map(),
    subscribe: () => () => {},
} as any;

let note: any;

const Note = () => {
    note = useCreateBlockNote({
        schema: BlockNoteSchema.create() as any,
        initialContent: [{ type: "paragraph", content: "words" }],
        extensions: [CommentsExtension({ threadStore, resolveUsers: async () => [] })],
    });
    return (
        <BlockNoteView comments={false} editor={note}>
            <CommentsWithMentions
                host={{ kind: "note", noteType: 3, noteId: 9 }}
                myselfUserId="me"
                teamMemberProfiles={{}}
                teamMembers={[]}
            />
        </BlockNoteView>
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

const picker = () => document.querySelector(".bn-frimousse-picker");
const savedText = () => createThread.mock.calls[0]?.[0].initialComment.body[0].content[0].text;

beforeEach(() => createThread.mockClear());
afterEach(() => cleanup());

describe("the comment box on a note (MIP-3766)", () => {
    it.each([
        ["Ctrl+Enter", { ctrlKey: true }],
        ["Enter", {}],
    ])("saves a comment ending in a time with %s", async (_name, keys) => {
        const box = await openCommentBox();
        await type(box, "see you at 10:30");

        await press(box, keys);

        expect(createThread).toHaveBeenCalledTimes(1);
        expect(savedText()).toBe("see you at 10:30");
    });

    // Only the key being taken can be seen here: jsdom is no Mac, so the box saves on Ctrl.
    it("leaves the time alone on Cmd+Enter", async () => {
        const box = await openCommentBox();
        await type(box, "see you at 10:30");

        await press(box, { metaKey: true });

        expect(box.textContent).toBe("see you at 10:30");
    });

    it.each([
        ["at the start of a line", ":smile"],
        ["after a space", "thanks :smile"],
        ["after Japanese text", "ありがとう:smile"],
    ])("still opens the emoji picker %s", async (_name, text) => {
        const box = await openCommentBox();
        await type(box, text);
        await waitFor(() => expect(picker()?.textContent).toBeTruthy());
    });

    it("keeps the picker shut inside a word", async () => {
        const box = await openCommentBox();
        await type(box, "thanks:smile");
        expect(picker()).toBeNull();
    });
});
