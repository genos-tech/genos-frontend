import { createExtension } from "@blocknote/core";
import type { Node as PMNode } from "prosemirror-model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "prosemirror-state";

/**
 * A task template's instruction ("One or two lines on what this task delivers.") is real italic grey
 * text, so what someone typed in its place came out italic and grey too (MIP-2792). Once the whole
 * instruction is deleted, or typed over, the line goes back to plain text.
 *
 * Only a line that was ENTIRELY italic and grey counts, so styles someone applied to part of a line
 * of their own stay as they are.
 */
const isPromptLine = (block: PMNode): boolean => {
    if (!block.isTextblock || block.content.size === 0) return false;
    let prompt = true;
    block.forEach((child) => {
        const italic = child.marks.some((m) => m.type.name === "italic");
        const grey = child.marks.some(
            (m) => m.type.name === "textColor" && m.attrs.stringValue === "gray"
        );
        if (!italic || !grey) prompt = false;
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
    if (from > start || to < end) return null;
    if (now.textContent === line.textContent) return null;
    const plain = newState.tr;
    for (const name of ["italic", "textColor"]) {
        const mark = newState.schema.marks[name];
        if (mark) plain.removeMark($at.start(), $at.end(), mark);
    }
    return plain.setStoredMarks([]);
};

export const promptStyleReset = createExtension({
    key: "prompt-style-reset",
    prosemirrorPlugins: [
        new Plugin({
            key: new PluginKey("promptStyleReset"),
            appendTransaction: resetPromptStyle,
        }),
    ],
});
