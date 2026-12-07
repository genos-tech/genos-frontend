/**
 * MIP-3036: with undo working again in the collaborative bodies, one person's Cmd+Z must not
 * delete what someone else wrote.
 *
 * Upstream y-prosemirror keeps only paragraphs and text from an undo, so undoing a block you had
 * created removed its container, and with it whatever a teammate had since typed inside. The
 * filter is replaced in `patches/y-prosemirror+1.3.7.patch`.
 *
 * Two real BlockNote editors on two real Y.Docs that pass each other their updates.
 */
import { act } from "react";
import { BlockNoteEditor } from "@blocknote/core";
import { blocksToYXmlFragment, withCollaboration } from "@blocknote/core/yjs";
import { afterEach, describe, expect, it } from "vitest";
import { yUndoPluginKey } from "y-prosemirror";
import { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";

import {
    createHeadlessNoteEditor,
    createHeadlessNoteSchema,
} from "../components/editors/headlessNoteSchema";

// The editors are driven through BlockNote's API with loosely typed blocks.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Editor = any;

const FRAGMENT = "document-store";
const THEIRS = "THEIRS";

const peer = (doc: Y.Doc): Editor => {
    const editor: Editor = BlockNoteEditor.create(
        withCollaboration({
            schema: createHeadlessNoteSchema(),
            collaboration: {
                provider: { document: doc, awareness: new Awareness(doc) },
                fragment: doc.getXmlFragment(FRAGMENT),
                user: { name: "someone", color: "#000000" },
            },
        }) as never
    );
    editor.mount(document.body.appendChild(document.createElement("div")));
    return editor;
};

/** Me and a teammate on one document, with a stored line in it or nothing at all. */
const open = async (stored: boolean) => {
    const mine = new Y.Doc();
    const theirs = new Y.Doc();
    if (stored) {
        const server = new Y.Doc();
        blocksToYXmlFragment(
            createHeadlessNoteEditor(),
            [{ id: "s1", type: "paragraph", content: "stored" }] as never,
            server.getXmlFragment(FRAGMENT)
        );
        Y.applyUpdate(mine, Y.encodeStateAsUpdate(server), "remote");
        Y.applyUpdate(theirs, Y.encodeStateAsUpdate(server), "remote");
    }
    mine.on("update", (update: Uint8Array, origin: unknown) => {
        if (origin !== "remote") Y.applyUpdate(theirs, update, "remote");
    });
    theirs.on("update", (update: Uint8Array, origin: unknown) => {
        if (origin !== "remote") Y.applyUpdate(mine, update, "remote");
    });
    const editors = { me: peer(mine), them: peer(theirs) };
    await new Promise((resolve) => setTimeout(resolve, 20));
    return editors;
};

/** One action, as its own undo step. */
const step = (editor: Editor, action: () => void) => {
    yUndoPluginKey.getState(editor.prosemirrorState)!.undoManager.stopCapturing();
    act(action);
};
const json = (editor: Editor) => JSON.stringify(editor.document);
// A block kept for the teammate loses its id with the undo and is given a new one.
const withoutIds = (document: string) => document.replace(/"id":"[^"]*",/g, "");
const undoThrice = (editor: Editor) => {
    for (let i = 0; i < 3; i++) act(() => editor.undo());
};
const redoThrice = (editor: Editor) => {
    for (let i = 0; i < 3; i++) act(() => editor.redo());
};
const typeAtEnd = (editor: Editor, index: number, words: string) => {
    editor.setTextCursorPosition(editor.document[index], "end");
    editor.insertInlineContent(words);
};
const addAfter = (editor: Editor, index: number, block: object) =>
    editor.insertBlocks([block], editor.document[index], "after");
/** Adds a line under block `index` and indents it, so it nests inside that block. */
const nestUnder = (editor: Editor, index: number) => {
    addAfter(editor, index, { type: "paragraph", content: THEIRS });
    editor.setTextCursorPosition(editor.document[index + 1], "end");
    editor.nestBlock();
};
const typeInEmptyCell = (editor: Editor) => {
    const view = editor.prosemirrorView;
    let at = -1;
    view.state.doc.descendants((node: any, pos: number) => {
        if (node.type.name === "tableParagraph" && node.textContent === "") at = pos + 1;
        return true;
    });
    view.dispatch(view.state.tr.insertText(THEIRS, at));
};
const enterAtEnd = (editor: Editor) => {
    editor.setTextCursorPosition(editor.document[0], "end");
    const view = editor.prosemirrorView;
    view.dispatch(view.state.tr.split(view.state.selection.from, 2));
};
const table = {
    type: "table",
    content: { type: "tableContent", rows: [{ cells: ["a1", "a2"] }, { cells: ["", ""] }] },
};
const image = { type: "image", props: { url: "https://example.test/a.png" } };

type Case = [string, boolean, (me: Editor) => void, (them: Editor) => void];
const cases: Case[] = [
    ["my first words", false, (me) => typeAtEnd(me, 0, "mine"), (t) => typeAtEnd(t, 0, THEIRS)],
    [
        "a line I added",
        true,
        (me) => addAfter(me, 0, { type: "paragraph", content: "mine" }),
        (t) => typeAtEnd(t, 1, THEIRS),
    ],
    [
        "a heading I added",
        true,
        (me) => addAfter(me, 0, { type: "heading", content: "mine" }),
        (t) => typeAtEnd(t, 1, THEIRS),
    ],
    ["a line I made with Enter", true, enterAtEnd, (t) => typeAtEnd(t, 1, THEIRS)],
    [
        "a new line after my first words",
        false,
        (me) => typeAtEnd(me, 0, "mine"),
        (t) => addAfter(t, 0, { type: "paragraph", content: THEIRS }),
    ],
    [
        "a line nested under my bullet",
        true,
        (me) => addAfter(me, 0, { type: "bulletListItem", content: "mine" }),
        (t) => nestUnder(t, 1),
    ],
    [
        "a line nested under my first words",
        false,
        (me) => typeAtEnd(me, 0, "mine"),
        (t) => nestUnder(t, 0),
    ],
    [
        "a line nested under an image I added",
        true,
        (me) => addAfter(me, 0, image),
        (t) => nestUnder(t, 1),
    ],
    [
        "a block whose type they changed",
        true,
        (me) => addAfter(me, 0, { type: "paragraph", content: "mine" }),
        (t) => {
            t.updateBlock(t.document[1], { type: "heading" });
            typeAtEnd(t, 1, THEIRS);
        },
    ],
    ["a cell of a table I added", true, (me) => addAfter(me, 0, table), typeInEmptyCell],
];

afterEach(() => {
    document.body.innerHTML = "";
});

describe("undoing my own block keeps what a teammate wrote in it (MIP-3036)", () => {
    it.each(cases)("%s", async (_name, stored, mineAction, theirAction) => {
        const { me, them } = await open(stored);
        step(me, () => mineAction(me));
        step(them, () => theirAction(them));
        const both = json(me);
        expect(both).toContain(THEIRS);

        undoThrice(me);
        // Something that changes no text, as a cursor move does in the browser.
        act(() => me.prosemirrorView.dispatch(me.prosemirrorState.tr));

        expect(json(them)).toContain(THEIRS);
        expect(json(me)).toBe(json(them));

        redoThrice(me);

        expect(json(me)).toBe(json(them));
        expect(withoutIds(json(me))).toBe(withoutIds(both));
    });
});

describe("undo and redo stay exact when I am alone (MIP-3036)", () => {
    const nested = {
        type: "bulletListItem",
        content: "parent",
        children: [{ type: "bulletListItem", content: "child" }],
    };
    const actions: ((me: Editor) => void)[] = [
        (me) => typeAtEnd(me, 0, " typed"),
        (me) => addAfter(me, 0, { type: "paragraph", content: "second" }),
        (me) => me.updateBlock(me.document[1], { type: "heading", props: { level: 2 } }),
        (me) => addAfter(me, 1, nested),
        (me) => me.updateBlock(me.document[2], { type: "checkListItem" }),
        enterAtEnd,
        (me) => addAfter(me, 0, table),
        (me) => addAfter(me, 0, image),
        (me) => me.removeBlocks([me.document[1]]),
    ];

    it("walks back to the stored body and forward again, one step at a time", async () => {
        const { me } = await open(true);
        const states = [json(me)];
        for (const action of actions) {
            step(me, () => action(me));
            states.push(json(me));
        }

        for (let i = actions.length - 1; i >= 0; i--) {
            act(() => me.undo());
            expect(json(me), `undo of step ${i + 1}`).toBe(states[i]);
        }
        for (let i = 1; i <= actions.length; i++) {
            act(() => me.redo());
            expect(json(me), `redo of step ${i}`).toBe(states[i]);
        }
    });
});
