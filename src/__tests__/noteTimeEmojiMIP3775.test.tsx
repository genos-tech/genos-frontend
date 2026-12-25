/**
 * A note, a task's text and a to-do keep a time as typed (MIP-3775): the ":" menu does not open
 * right after a Latin letter, a digit or ASCII punctuation, as in message boxes.
 *
 * The real editor and menus, typed into as ProseMirror reports typing.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act } from "react";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { SlashPreset } from "../components/editors/genos/genosSlashItems";
import { GenosSuggestionMenus } from "../components/editors/genos/GenosSuggestionMenus";

vi.mock("../components/editors/HashMention", () => ({
    HashSuggestionMenuController: () => null,
}));
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));

let editor: any;

const Document = ({ preset }: { preset: SlashPreset }) => {
    editor = useCreateBlockNote();
    return (
        <BlockNoteView editor={editor} emojiPicker={false} slashMenu={false}>
            <GenosSuggestionMenus
                editor={editor}
                slash={{ preset, setShowGifPicker: () => {} }}
                getMentionSources={() => ({
                    teamMemberProfiles: {},
                    teamMembers: [],
                    myselfUserId: "me",
                    mentionGroups: [],
                })}
            />
        </BlockNoteView>
    );
};

beforeAll(() => {
    // jsdom rects lack toJSON, which the SuggestionMenu extension calls.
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
});

afterEach(() => cleanup());

const settle = () => act(async () => new Promise((r) => setTimeout(r, 30)));

const mount = async (preset: SlashPreset) => {
    render(<Document preset={preset} />);
    await settle();
    await act(async () => {
        editor.focus();
    });
};

const type = async (text: string) => {
    for (const ch of text) {
        await act(async () => {
            const view = editor.prosemirrorView;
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

const enter = async () => {
    await act(async () => {
        editor.domElement.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
        );
    });
    await settle();
};

const emojiMenu = () => document.querySelector(".bn-suggestion-menu, .bn-grid-suggestion-menu");
const lines = () => editor.document.map((b: any) => b.content?.[0]?.text ?? "");

describe.each(["document", "todo"] as const)("a %s editor (MIP-3775)", (preset) => {
    it.each(["see you at 10:30", "a ratio of 16:10", "from 8:05"])(
        "keeps %s and starts a new line on Enter",
        async (text) => {
            await mount(preset);
            await type(text);
            await enter();
            expect(lines().slice(0, 2)).toEqual([text, ""]);
        }
    );

    it.each([
        ["at the start of a line", ":smile"],
        ["after a space", "thanks :smile"],
        ["after Japanese text", "ありがとう:smile"],
    ])("still opens the emoji menu %s", async (_name, text) => {
        await mount(preset);
        await type(text);
        expect(emojiMenu()?.textContent).toBeTruthy();
    });
});
