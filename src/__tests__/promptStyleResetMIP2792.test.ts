/** A template instruction's italic grey does not stick to what is typed in its place (MIP-2792). */
import { BlockNoteEditor } from "@blocknote/core";
import { afterEach, describe, expect, it } from "vitest";

import { promptStyleReset } from "../components/editors/sub/promptStyleReset";

const GREY = { italic: true, textColor: "gray" };
const mounted: HTMLElement[] = [];
const make = (content: unknown[]) => {
    const editor = BlockNoteEditor.create({
        initialContent: [{ id: "a", type: "paragraph", content }] as never,
        extensions: [promptStyleReset],
    });
    const el = document.createElement("div");
    document.body.appendChild(el);
    mounted.push(el);
    editor.mount(el);
    return editor;
};
afterEach(() => mounted.splice(0).forEach((el) => el.remove()));

const prompt = () => make([{ type: "text", text: "Instruction", styles: GREY }]);
const styles = (editor: ReturnType<typeof make>) =>
    (editor.document[0].content as { text: string; styles: object }[]).map((c) => [
        c.text,
        c.styles,
    ]);
const view = (editor: ReturnType<typeof make>) => editor.prosemirrorView;
const select = (editor: ReturnType<typeof make>, from: number, to: number) => {
    editor.setTextCursorPosition("a", "start");
    const start = view(editor).state.selection.from;
    editor._tiptapEditor.commands.setTextSelection({ from: start + from, to: start + to });
};
const type = (editor: ReturnType<typeof make>, text: string) => {
    const { from, to } = view(editor).state.selection;
    view(editor).dispatch(view(editor).state.tr.insertText(text, from, to));
};

describe("prompt style reset", () => {
    it("types plain text over a selected instruction", () => {
        const editor = prompt();
        select(editor, 0, 11);
        type(editor, "Mine");
        type(editor, " too");
        expect(styles(editor)).toEqual([["Mine too", {}]]);
    });

    it("types plain text after the instruction was deleted", () => {
        const editor = prompt();
        select(editor, 0, 11);
        view(editor).dispatch(view(editor).state.tr.deleteSelection());
        type(editor, "Mine");
        expect(styles(editor)).toEqual([["Mine", {}]]);
    });

    it("keeps the style while the instruction is only edited", () => {
        const editor = prompt();
        select(editor, 11, 11);
        type(editor, "!");
        expect(styles(editor)).toEqual([["Instruction!", GREY]]);
    });

    it("leaves a line that was only partly styled alone", () => {
        const editor = make([
            { type: "text", text: "Plain ", styles: {} },
            { type: "text", text: "grey", styles: GREY },
        ]);
        select(editor, 6, 10);
        type(editor, "mine");
        expect(styles(editor)).toEqual([
            ["Plain ", {}],
            ["mine", GREY],
        ]);
    });

    it("waits for an input method to finish before restyling", async () => {
        const editor = prompt();
        select(editor, 0, 11);
        const { from, to } = view(editor).state.selection;
        view(editor).dispatch(
            view(editor).state.tr.insertText("にほん", from, to).setMeta("composition", 1)
        );
        expect(styles(editor)).toEqual([["にほん", GREY]]);
        view(editor).dom.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
        await new Promise((done) => setTimeout(done, 100));
        expect(styles(editor)).toEqual([["にほん", {}]]);
    });

    it("keeps pasted formatting of its own", () => {
        const editor = prompt();
        select(editor, 0, 11);
        const { from, to } = view(editor).state.selection;
        const { schema } = view(editor).state;
        view(editor).dispatch(
            view(editor).state.tr.replaceWith(
                from,
                to,
                schema.text("slanted", [schema.marks.italic.create()])
            )
        );
        expect(styles(editor)).toEqual([["slanted", { italic: true }]]);
    });

    it("leaves a selection that runs into the next line alone", () => {
        const editor = BlockNoteEditor.create({
            initialContent: [
                {
                    id: "a",
                    type: "paragraph",
                    content: [{ type: "text", text: "Ask", styles: GREY }],
                },
                {
                    id: "b",
                    type: "paragraph",
                    content: [{ type: "text", text: "kept", styles: { italic: true } }],
                },
            ],
            extensions: [promptStyleReset],
        });
        const el = document.createElement("div");
        document.body.appendChild(el);
        mounted.push(el);
        editor.mount(el);
        editor.setSelection("a", "b");
        const { from } = editor.prosemirrorView.state.selection;
        editor._tiptapEditor.commands.setTextSelection({ from, to: from + 9 });
        editor.prosemirrorView.dispatch(editor.prosemirrorView.state.tr.deleteSelection());
        expect(JSON.stringify(editor.document[0].content)).toContain('"italic":true');
    });
});
