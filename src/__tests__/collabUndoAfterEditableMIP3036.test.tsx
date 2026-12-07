/**
 * MIP-3036: Cmd+Z and Cmd+Shift+Z did nothing in the task, milestone and note bodies.
 *
 * Those bodies are collaborative, so their undo is y-prosemirror's Yjs undo manager, not
 * ProseMirror's history. y-prosemirror makes that manager with the editor STATE and destroys
 * it with the editor VIEW (yjs/y-prosemirror#102). BlockNoteView remounts its view whenever
 * its `editable` prop changes, and every body opens read-only until it has loaded
 * (`editable={bodyLoaded}`): the view was made again on the same state, got back the
 * destroyed manager, and nothing typed after that could be undone. The comment and chat
 * editors use ProseMirror's history and were never affected.
 *
 * Fixed in `patches/y-prosemirror+1.3.7.patch`. Real BlockNote, real BlockNoteView, real
 * Y.Doc; the keys are pressed on the editor's own element.
 */
import { act } from "react";
import { BlockNoteEditor } from "@blocknote/core";
import { withCollaboration } from "@blocknote/core/yjs";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { yUndoPluginKey } from "y-prosemirror";
import { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";

let shown: BlockNoteEditor | null = null;

const Body = ({ doc, editable }: { doc: Y.Doc; editable: boolean }) => {
    const provider = { document: doc, awareness: new Awareness(doc) };
    const editor = useCreateBlockNote(
        withCollaboration({
            collaboration: {
                provider,
                fragment: doc.getXmlFragment("document-store"),
                user: { name: "me", color: "#000000" },
            },
        }) as never
    ) as unknown as BlockNoteEditor;
    shown = editor;
    return <BlockNoteView editable={editable} editor={editor} />;
};

const text = () => shown!.prosemirrorState.doc.textContent;

const type = (words: string) => {
    const view = shown!.prosemirrorView!;
    view.dispatch(view.state.tr.insertText(words, view.state.selection.from));
};

// ProseMirror's "Mod": Cmd on a Mac, Ctrl elsewhere (jsdom is "elsewhere").
const mac = /Mac|iP(hone|[oa]d)/.test(navigator.platform);

// Where the person presses it: on the editor's element, as the browser sends it.
const press = (key: string, shiftKey = false) =>
    shown!.prosemirrorView!.dom.dispatchEvent(
        new KeyboardEvent("keydown", {
            key,
            metaKey: mac,
            ctrlKey: !mac,
            shiftKey,
            bubbles: true,
            cancelable: true,
        })
    );

// What is typed within the undo manager's capture window counts as one step.
const nextStep = () => act(() => new Promise((resolve) => setTimeout(resolve, 600)));

afterEach(() => {
    cleanup();
    shown = null;
});

describe("undo in a collaborative body that opened read-only (MIP-3036)", () => {
    it("Cmd+Z undoes what was typed and Cmd+Shift+Z brings it back", async () => {
        const doc = new Y.Doc();
        const { rerender } = render(<Body doc={doc} editable={false} />);
        // The body has loaded: the editor turns editable, and BlockNote remounts its view.
        rerender(<Body doc={doc} editable={true} />);
        shown!.setTextCursorPosition(shown!.document[0], "end");

        act(() => type("first "));
        await nextStep();
        act(() => type("second"));
        await nextStep();
        expect(text()).toBe("first second");

        act(() => press("z"));
        expect(text()).toBe("first ");
        act(() => press("z"));
        expect(text()).toBe("");

        act(() => press("z", true));
        expect(text()).toBe("first ");
    });

    it("keeps working however many times the editor is turned read-only and back", async () => {
        const doc = new Y.Doc();
        const { rerender } = render(<Body doc={doc} editable={true} />);
        rerender(<Body doc={doc} editable={false} />);
        rerender(<Body doc={doc} editable={true} />);
        shown!.setTextCursorPosition(shown!.document[0], "end");

        act(() => type("typed"));
        await nextStep();
        rerender(<Body doc={doc} editable={false} />);
        rerender(<Body doc={doc} editable={true} />);

        // What was typed before the last remount is still in the undo history.
        act(() => press("z"));
        expect(text()).toBe("");
    });

    it("brings back the first words of a body with nothing stored", async () => {
        const doc = new Y.Doc();
        render(<Body doc={doc} editable={true} />);
        shown!.setTextCursorPosition(shown!.document[0], "end");
        act(() => type("first words"));
        await nextStep();

        // The undo empties the shared document; the editor still shows a blank line. Then
        // something that changes no text happens, as a cursor move does in the browser.
        act(() => press("z"));
        act(() => shown!.prosemirrorView!.dispatch(shown!.prosemirrorState.tr));
        act(() => press("z", true));

        expect(text()).toBe("first words");
    });

    it("typing in a line that was already there takes back only my own words", async () => {
        // The stored body arrives from the collab server, not from this editor.
        const theirs = new Y.Doc();
        const group = new Y.XmlElement("blockGroup");
        const container = new Y.XmlElement("blockContainer");
        const paragraph = new Y.XmlElement("paragraph");
        const words = new Y.XmlText("stored ");
        theirs.getXmlFragment("document-store").insert(0, [group]);
        group.insert(0, [container]);
        container.setAttribute("id", "stored-block");
        container.insert(0, [paragraph]);
        paragraph.insert(0, [words]);

        const doc = new Y.Doc();
        Y.applyUpdate(doc, Y.encodeStateAsUpdate(theirs), "remote");
        const { rerender } = render(<Body doc={doc} editable={false} />);
        await nextStep();
        rerender(<Body doc={doc} editable={true} />);
        shown!.setTextCursorPosition(shown!.document[0], "end");
        act(() => type("mine "));
        await nextStep();

        // A teammate keeps typing in the same line.
        Y.applyUpdate(theirs, Y.encodeStateAsUpdate(doc));
        words.insert(words.length, "teammate");
        act(() =>
            Y.applyUpdate(doc, Y.encodeStateAsUpdate(theirs, Y.encodeStateVector(doc)), "remote")
        );
        expect(text()).toBe("stored mine teammate");

        act(() => press("z"));
        act(() => press("z"));
        expect(text()).toBe("stored teammate");
    });

    it("does not listen again to a Y.Doc that is gone", () => {
        const doc = new Y.Doc();
        render(<Body doc={doc} editable={true} />);
        const { undoManager } = yUndoPluginKey.getState(shown!.prosemirrorState)!;

        // The view is made again after the old document was destroyed (a document swap).
        doc.destroy();
        act(() => {
            shown!.unmount();
            shown!.mount(document.body.appendChild(document.createElement("div")));
        });

        expect(undoManager.trackedOrigins.has(undoManager)).toBe(false);
    });
});
