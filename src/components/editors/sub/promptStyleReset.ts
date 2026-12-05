import { createExtension } from "@blocknote/core";
import type { Mark, Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "prosemirror-state";

/**
 * A task template's instruction ("One or two lines on what this task delivers.") is real italic grey
 * text, so what someone typed in its place came out italic and grey too (MIP-2792). Once the whole
 * instruction is deleted, or typed over, the line goes back to plain text.
 *
 * Only a line that was ENTIRELY italic and grey counts, so styles someone applied to part of a line
 * of their own stay as they are.
 */
const isGrey = (mark: Mark) => mark.type.name === "textColor" && mark.attrs.stringValue === "gray";

/** Italic AND grey: the instruction's own style, not one of the two someone chose. */
const isPromptText = (node: PMNode) =>
    node.marks.some((m) => m.type.name === "italic") && node.marks.some(isGrey);

const isPromptLine = (block: PMNode): boolean => {
    if (!block.isTextblock || block.content.size === 0) return false;
    let prompt = true;
    block.forEach((child) => {
        if (!isPromptText(child)) prompt = false;
    });
    return prompt;
};

export const resetPromptStyle = (
    transactions: readonly Transaction[],
    oldState: EditorState,
    newState: EditorState
): Transaction | null => {
    // Only this person's own edit: not a collaborator's (Yjs sync), an undo or a redo.
    if (transactions.length !== 1) return null;
    const [tr] = transactions;
    if (!tr.docChanged || tr.getMeta("y-sync$") || tr.getMeta("history$")) return null;

    // The line the edit started in, and whether the edit took away all of it.
    const { $from, from, to } = oldState.selection;
    const line = $from.parent;
    if (!isPromptLine(line)) return null;
    const start = $from.start();
    const end = $from.end();
    const at = tr.mapping.map(start, -1);
    const $at = newState.doc.resolve(Math.min(at, newState.doc.content.size));
    const now = $at.parent;
    if (!now.isTextblock) return null;

    if (now.content.size === 0) return newState.tr.setStoredMarks([]);

    // Typed or pasted over a selection of the whole instruction.
    // A selection running into the next line is an ordinary edit.
    if (from > start || to !== end) return null;
    if (now.textContent === line.textContent) return null;
    // Restyling text an input method is still composing ends the composition early ("n日本"), so
    // that line is only noted here and restyled once the composition is over.
    if (tr.getMeta("composition") !== undefined) {
        return newState.tr.setMeta(composedLine, $at.start());
    }
    return plainLine(newState, $at.start());
};

const plainLine = (state: EditorState, pos: number): Transaction => {
    const $pos = state.doc.resolve(pos);
    const plain = state.tr;
    // Only text carrying both: pasted formatting of its own stays.
    $pos.parent.forEach((child, offset) => {
        if (!isPromptText(child)) return;
        const from = $pos.start() + offset;
        child.marks
            .filter((m) => m.type.name === "italic" || isGrey(m))
            .forEach((m) => plain.removeMark(from, from + child.nodeSize, m));
    });
    return plain.setStoredMarks([]);
};

/** Where a line waiting for its composition to end starts, or null. */
const composedLine = new PluginKey<number | null>("promptStyleReset");

export const promptStyleReset = createExtension({
    key: "prompt-style-reset",
    prosemirrorPlugins: [
        new Plugin<number | null>({
            key: composedLine,
            state: {
                init: () => null,
                apply: (tr, pos) => {
                    const noted = tr.getMeta(composedLine) as number | null | undefined;
                    if (noted !== undefined) return noted;
                    return pos === null ? null : tr.mapping.map(pos);
                },
            },
            appendTransaction: resetPromptStyle,
            // Its own listener: `handleDOMEvents` stops at the first plugin that claims an event.
            view: (view) => {
                let timer: ReturnType<typeof setTimeout> | undefined;
                const restyle = () => {
                    // After ProseMirror has read the composed text. If the next composition has
                    // already begun, its own end brings us back here.
                    clearTimeout(timer);
                    timer = setTimeout(() => {
                        if (view.composing) return;
                        const pos = composedLine.getState(view.state);
                        if (pos === null || pos === undefined) return;
                        view.dispatch(plainLine(view.state, pos).setMeta(composedLine, null));
                    }, 50);
                };
                const dom = view.dom;
                dom.addEventListener("compositionend", restyle);
                return {
                    destroy: () => {
                        clearTimeout(timer);
                        dom.removeEventListener("compositionend", restyle);
                    },
                };
            },
        }),
    ],
});
