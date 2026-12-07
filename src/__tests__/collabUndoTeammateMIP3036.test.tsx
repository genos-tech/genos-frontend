/**
 * MIP-3036: with undo working again in the collaborative bodies, what does my Cmd+Z do when a
 * teammate has since typed in the line my step touched?
 *
 * The rule pinned here: the stored text survives, the document stays valid and the same for both
 * of us, my step is taken back, and Cmd+Shift+Z puts it back.
 *
 * The limit pinned here: what the teammate typed into a line my step created or rewrote goes with
 * my undo (my redo returns it; their own undo cannot).
 *
 * Two real BlockNote editors on two real Y.Docs that pass each other their updates.
 */
import { act } from "react";
import { BlockNoteEditor } from "@blocknote/core";
import { blocksToYXmlFragment, withCollaboration } from "@blocknote/core/yjs";
import { TextSelection } from "prosemirror-state";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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
const table = {
    type: "table",
    content: { type: "tableContent", rows: [{ cells: ["a1", "a2"] }, { cells: ["b1", "b2"] }] },
};
const STORED = [
    { type: "paragraph", content: "one" },
    { type: "bulletListItem", content: "two" },
    { type: "heading", content: "three" },
    { type: "paragraph", content: "four" },
    table,
];
const STORED_WORDS = ["one", "two", "three", "four", "a1", "a2", "b1", "b2"];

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

/** Me and a teammate on one document, with a stored body in it or nothing at all. */
const open = async (stored: boolean) => {
    const mine = new Y.Doc();
    const theirs = new Y.Doc();
    if (stored) {
        const server = new Y.Doc();
        blocksToYXmlFragment(
            createHeadlessNoteEditor(),
            STORED as never,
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
    const editors = { me: peer(mine), them: peer(theirs), yDoc: theirs };
    await new Promise((resolve) => setTimeout(resolve, 20));
    return editors;
};

/** One action, as its own undo step. */
const step = (editor: Editor, action: () => void) => {
    yUndoPluginKey.getState(editor.prosemirrorState)!.undoManager.stopCapturing();
    act(action);
};
const textOf = (content: any): string =>
    Array.isArray(content)
        ? content.map((part: any) => part.text ?? "").join("")
        : content?.rows
          ? content.rows
                .map((row: any) => row.cells.map((c: any) => textOf(c.content ?? c)).join("|"))
                .join("/")
          : "";
/** Types, nesting, order and words; the teammate's words left out. */
const outline = (blocks: any[]): string =>
    blocks
        .map(
            (block) =>
                `${block.type}:${textOf(block.content).replaceAll(THEIRS, "")}` +
                (block.children.length ? `{${outline(block.children)}}` : "")
        )
        .join(", ");
const json = (editor: Editor) => JSON.stringify(editor.document);
/** Something that changes no text, as a cursor move does in the browser. */
const settle = (...editors: Editor[]) =>
    editors.forEach((e) => act(() => e.prosemirrorView.dispatch(e.prosemirrorState.tr)));

const typeAtEnd = (editor: Editor, block: any, words: string) => {
    editor.setTextCursorPosition(block, "end");
    editor.insertInlineContent(words);
};
const typeInBlock = (index: number) => (them: Editor) =>
    typeAtEnd(them, them.document[index], THEIRS);
const positionOfText = (editor: Editor, words: string) => {
    let at = -1;
    editor.prosemirrorState.doc.descendants((node: any, pos: number) => {
        if (node.isText && node.text === words) at = pos;
        return true;
    });
    return at;
};
const retype = (index: number, type: string) => (me: Editor) =>
    me.updateBlock(me.document[index], { type });
const backspaceAtStart = (index: number) => (me: Editor) => {
    me.setTextCursorPosition(me.document[index], "start");
    const view = me.prosemirrorView;
    const event = new KeyboardEvent("keydown", { key: "Backspace" });
    view.someProp("handleKeyDown", (handle: any) => handle(view, event));
};
const pasteOverTwoLines = (me: Editor) => {
    const view = me.prosemirrorView;
    const selection = TextSelection.create(
        view.state.doc,
        positionOfText(me, "three") + 5,
        positionOfText(me, "four")
    );
    view.dispatch(view.state.tr.setSelection(selection));
    me.pasteHTML("<p>pasted</p><h1>heading</h1><p>more</p>");
};
const addTableRow = (me: Editor) => {
    const block = me.document[4];
    me.updateBlock(block, {
        content: { ...block.content, rows: [...block.content.rows, { cells: ["", ""] }] },
    });
};
const typeInNewRow = (them: Editor) => {
    const view = them.prosemirrorView;
    const empty: number[] = [];
    view.state.doc.descendants((node: any, pos: number) => {
        if (node.type.name === "tableParagraph" && node.textContent === "") empty.push(pos + 1);
        return true;
    });
    view.dispatch(view.state.tr.insertText(THEIRS, empty[empty.length - 1]));
};

interface Case {
    name: string;
    stored?: boolean;
    mine: (me: Editor) => void;
    theirs: (them: Editor) => void;
    /** Whether what the teammate typed is still there after my undo. */
    theirsKept?: boolean;
}

const cases: Case[] = [
    { name: "a line turned into a heading", mine: retype(0, "heading"), theirs: typeInBlock(0) },
    {
        name: "a line turned into a bullet",
        mine: retype(0, "bulletListItem"),
        theirs: typeInBlock(0),
    },
    {
        name: "a heading turned into plain text",
        mine: retype(2, "paragraph"),
        theirs: typeInBlock(2),
    },
    {
        name: "a bullet turned into plain text",
        mine: retype(1, "paragraph"),
        theirs: typeInBlock(1),
    },
    {
        name: "Backspace at the start of a bullet",
        mine: backspaceAtStart(1),
        theirs: typeInBlock(1),
    },
    {
        name: "a paste over two lines",
        mine: pasteOverTwoLines,
        theirs: (them) =>
            typeAtEnd(
                them,
                them.document.find((b: any) => textOf(b.content) === "heading"),
                THEIRS
            ),
    },
    {
        name: "an indented line",
        mine: (me) => {
            me.setTextCursorPosition(me.document[1], "end");
            me.nestBlock();
        },
        theirs: (them) => typeAtEnd(them, them.document[0].children[0], THEIRS),
    },
    {
        name: "a moved line",
        mine: (me) => {
            me.setTextCursorPosition(me.document[1], "end");
            me.moveBlocksDown();
        },
        theirs: typeInBlock(2),
    },
    { name: "a new table row", mine: addTableRow, theirs: typeInNewRow },
    {
        name: "a line I added",
        mine: (me) =>
            me.insertBlocks([{ type: "paragraph", content: "mine" }], me.document[0], "after"),
        theirs: typeInBlock(1),
    },
    {
        name: "my first words in an empty body",
        stored: false,
        mine: (me) => typeAtEnd(me, me.document[0], "mine"),
        theirs: typeInBlock(0),
    },
];

// jsdom has no ClipboardEvent, which a paste builds.
beforeAll(() => {
    vi.stubGlobal("ClipboardEvent", class extends Event {});
});
afterAll(() => {
    vi.unstubAllGlobals();
});
afterEach(() => {
    document.body.innerHTML = "";
});

describe("my undo after a teammate typed where my step was (MIP-3036)", () => {
    it.each(cases)("$name", async ({ stored = true, mine, theirs, theirsKept = false }) => {
        const { me, them, yDoc } = await open(stored);
        const original = outline(me.document);
        step(me, () => mine(me));
        const changed = outline(me.document);
        expect(changed).not.toBe(original);
        step(them, () => theirs(them));
        expect(json(me)).toContain(THEIRS);

        act(() => me.undo());
        settle(me, them);

        me.prosemirrorState.doc.check();
        them.prosemirrorState.doc.check();
        // With nothing left in the shared document each editor shows its own blank line.
        const same = (editor: Editor) => json(editor).replace(/"id":"[^"]*",/g, "");
        expect(same(me)).toBe(same(them));
        if (stored) expect(json(me)).toBe(json(them));
        const shared = yDoc.getXmlFragment(FRAGMENT).toString();
        if (stored) for (const words of STORED_WORDS) expect(shared).toContain(words);
        expect(outline(me.document)).toBe(original);
        expect(json(me).includes(THEIRS)).toBe(theirsKept);

        act(() => me.redo());
        settle(me, them);

        expect(json(me)).toBe(json(them));
        expect(outline(me.document)).toBe(changed);
        expect(json(me)).toContain(THEIRS);
    });
});

describe("undo and redo stay exact when I am alone (MIP-3036)", () => {
    const nested = {
        type: "bulletListItem",
        content: "parent",
        children: [{ type: "bulletListItem", content: "child" }],
    };
    const actions: ((me: Editor) => void)[] = [
        (me) => typeAtEnd(me, me.document[0], " typed"),
        retype(2, "paragraph"),
        backspaceAtStart(1),
        (me) => me.insertBlocks([nested], me.document[1], "after"),
        (me) => me.updateBlock(me.document[2], { type: "checkListItem" }),
        pasteOverTwoLines,
        (me) => me.removeBlocks([me.document[1]]),
    ];

    it("walks back to the stored body and forward again, one step at a time", async () => {
        const { me } = await open(true);
        const states = [json(me)];
        for (const action of actions) {
            step(me, () => action(me));
            states.push(json(me));
            expect(states.at(-1)).not.toBe(states.at(-2));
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
