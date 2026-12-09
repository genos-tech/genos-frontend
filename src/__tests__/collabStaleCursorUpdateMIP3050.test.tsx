/**
 * MIP-3050: the browser console logged `RangeError: Applying a mismatched transaction`
 * (from `y-prosemirror`'s `updateMetas`) when the Notes page opened a task preview.
 *
 * y-prosemirror does not refresh the remote cursors the moment the awareness changes: it
 * queues the refresh with `setTimeout(0)` and then dispatches a transaction on the VIEW that
 * asked. BlockNoteView remounts its view whenever `editable` changes, and every collaborative
 * body opens read-only until it has loaded (`editable={bodyLoaded}`). The provider's
 * "connected" awareness change and that remount land in the same tick, so the queued refresh
 * ran on a view that had just been destroyed. A destroyed view keeps the state it died with,
 * and BlockNote's editor applies the transaction to its CURRENT view: when the new view
 * already shows the stored body, the old state's document differs and ProseMirror throws.
 * The guard y-prosemirror has for this (`binding.isDestroyed`) names a property its binding
 * does not have in 1.3.7, so it never filtered anything.
 *
 * Fixed in `patches/y-prosemirror+1.3.7.patch`: the refresh skips a destroyed view. Real
 * BlockNote, real BlockNoteView, real Y.Doc and awareness; the queued refresh is run by a
 * fake clock so the order of events is exact, not a race.
 */
import { act } from "react";
import { BlockNoteEditor } from "@blocknote/core";
import { withCollaboration } from "@blocknote/core/yjs";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";

let shown: BlockNoteEditor | null = null;

// How BlockNote draws a teammate's cursor (`YCursorPlugin`).
const CURSOR = ".bn-collaboration-cursor__base";

const Body = ({
    doc,
    awareness,
    editable,
}: {
    doc: Y.Doc;
    awareness: Awareness;
    editable: boolean;
}) => {
    const provider = { document: doc, awareness };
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

// The stored body as the collab server sends it: one block holding one line of text.
const storedBody = (words: string) => {
    const theirs = new Y.Doc();
    const group = new Y.XmlElement("blockGroup");
    const container = new Y.XmlElement("blockContainer");
    const paragraph = new Y.XmlElement("paragraph");
    theirs.getXmlFragment("document-store").insert(0, [group]);
    group.insert(0, [container]);
    container.setAttribute("id", "stored-block");
    container.insert(0, [paragraph]);
    paragraph.insert(0, [new Y.XmlText(words)]);
    return Y.encodeStateAsUpdate(theirs);
};

afterEach(() => {
    vi.useRealTimers();
    cleanup();
    shown = null;
});

describe("a remote-cursor refresh queued for a view that is then replaced (MIP-3050)", () => {
    it("does not throw when the new view already shows the stored body", () => {
        const doc = new Y.Doc();
        const awareness = new Awareness(doc);
        const { rerender } = render(<Body awareness={awareness} doc={doc} editable={false} />);
        const firstView = shown!.prosemirrorView!;

        // Only the clock is fake, from here on: y-prosemirror queues its refresh with it.
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

        // 1. The provider connects: the awareness changes, and y-prosemirror queues a cursor
        //    refresh for the view that is on screen now.
        act(() => awareness.setLocalStateField("probe", 1));

        // 2. The body has loaded: the editor turns editable and BlockNote replaces its view.
        rerender(<Body awareness={awareness} doc={doc} editable={true} />);
        expect(firstView.isDestroyed).toBe(true);
        expect(shown!.prosemirrorView).not.toBe(firstView);

        // 3. The stored body arrives, and the new view shows it.
        act(() => Y.applyUpdate(doc, storedBody("stored"), "remote"));
        expect(text()).toBe("stored");

        // 4. The queued refresh runs one tick late, on the view that no longer exists.
        expect(() => vi.advanceTimersByTime(1)).not.toThrow();
        expect(text()).toBe("stored");
    });

    it("still refreshes the cursors of the view that is on screen", () => {
        const doc = new Y.Doc();
        const awareness = new Awareness(doc);
        Y.applyUpdate(doc, storedBody("stored"), "remote");
        const { container } = render(<Body awareness={awareness} doc={doc} editable={true} />);
        expect(text()).toBe("stored");
        expect(container.querySelector(CURSOR)).toBeNull();

        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

        // A teammate's cursor arrives: it is shown by the queued refresh, not before.
        const fragment = doc.getXmlFragment("document-store");
        const at = Y.createRelativePositionFromTypeIndex(fragment, 0);
        const cursor = { anchor: at, head: at };
        awareness.states.set(4242, {
            user: { name: "teammate", color: "#ff0000" },
            cursor: JSON.parse(JSON.stringify(cursor)),
        });
        act(() => {
            awareness.emit("change", [{ added: [4242], updated: [], removed: [] }, "remote"]);
        });
        expect(container.querySelector(CURSOR)).toBeNull();

        act(() => {
            vi.advanceTimersByTime(1);
        });
        expect(container.querySelector(CURSOR)).not.toBeNull();
    });
});
