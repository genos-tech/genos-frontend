import { TextSelection } from "prosemirror-state";

/* eslint-disable @typescript-eslint/no-explicit-any -- any schema's editor */

/**
 * Inline content at the cursor, without taking anything away: selected text stays (the content
 * goes after it), and on a block that holds no text (a picture, a file) it goes on a new line
 * under it.
 */
export const insertAtCursor = (editor: any, content: any[]) => {
    const { block } = editor.getTextCursorPosition();
    if (block.content === undefined) {
        editor.insertBlocks([{ type: "paragraph", content }], block, "after");
        return;
    }
    editor.transact((tr: any) => {
        tr.setSelection(TextSelection.create(tr.doc, tr.selection.to));
    });
    editor.insertInlineContent(content);
};
