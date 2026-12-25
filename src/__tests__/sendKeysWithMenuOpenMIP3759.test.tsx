/**
 * Cmd/Ctrl+Enter while a suggestion menu is open (MIP-3759).
 *
 * BlockNote's menu takes every Enter on the editor, chord included, also when it lists nothing:
 * a message ending in an address with a path ("example.com/login") could not be sent.
 *
 * The real editor, menus and composer hook, typed into as ProseMirror reports typing
 * (`handleTextInput`, where a trigger character opens its menu).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act } from "react";
import { BlockNoteSchema } from "@blocknote/core";
import { SuggestionMenu } from "@blocknote/core/extensions";
import { BlockNoteView } from "@blocknote/mantine";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { useChatComposer } from "../components/editors/composer/useChatComposer";
import { SlashPreset } from "../components/editors/genos/genosSlashItems";
import { GenosSuggestionMenus } from "../components/editors/genos/GenosSuggestionMenus";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("../components/editors/HashMention", () => ({
    HashSuggestionMenuController: () => null,
}));
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));

const submit = vi.fn();
let editor: any;

const Composer = ({ preset }: { preset: SlashPreset }) => {
    const composer = useChatComposer({
        schema: BlockNoteSchema.create() as any,
        dictionary: undefined as any,
        submit,
    });
    editor = composer.editor;
    return (
        <BlockNoteView
            editor={composer.editor}
            emojiPicker={false}
            formattingToolbar={false}
            sideMenu={false}
            slashMenu={false}
            onChange={composer.viewProps.onChange}
            onKeyDown={composer.viewProps.onKeyDown}
        >
            <GenosSuggestionMenus
                editor={composer.editor}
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
    // ProseMirror measures the caret to scroll to it.
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
    Range.prototype.getBoundingClientRect = () => new DOMRect();
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 20)));

const mount = async (preset: SlashPreset = "chat") => {
    render(<Composer preset={preset} />);
    await settle();
    await act(async () => {
        editor.focus();
    });
};

/** Type as a person does: one character at a time, through ProseMirror's text input. */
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

const press = async (init: KeyboardEventInit) => {
    await act(async () => {
        editor.domElement.dispatchEvent(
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

const menu = () => document.querySelector(".bn-suggestion-menu");
const menuItems = () =>
    [...document.querySelectorAll(".bn-suggestion-menu [role=option]")].map(
        (el) => el.textContent
    );
/** The popover fades out before it leaves the page. */
const menuCloses = () => waitFor(() => expect(menu()).toBeNull());
const sentText = () => submit.mock.calls[0]?.[0][0].content[0].text;

beforeEach(() => {
    localStorage.clear();
    submit.mockReset();
});
afterEach(() => cleanup());

describe.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
])("%s+Enter with a menu open (MIP-3759)", (_name, chord) => {
    it('sends while the "/" menu shows "No items found"', async () => {
        await mount();
        await type("see /zq");
        expect(menu()?.textContent).toContain("No items found");

        await press(chord);

        expect(submit).toHaveBeenCalledTimes(1);
        expect(sentText()).toBe("see /zq");
        await menuCloses();
    });

    it('sends while the "@" menu shows "No items found"', async () => {
        await mount();
        await type("ask @zq");
        expect(menu()).not.toBeNull();
        expect(menuItems()).toEqual([]);

        await press(chord);

        expect(submit).toHaveBeenCalledTimes(1);
        expect(sentText()).toBe("ask @zq");
    });

    it.each(["Details are on example.com/login", "The guide: https://example.com/docs/image"])(
        "sends a message that ends in an address: %s",
        async (message) => {
            await mount();
            await type(message);

            await press(chord);

            expect(submit).toHaveBeenCalledTimes(1);
            expect(sentText()).toBe(message);
        }
    );
});

describe('the "/" menu (MIP-3759)', () => {
    it.each([
        ["at the start of a line", "/head"],
        ["after a space", "note /head"],
        ["after Japanese text, which has no spaces", "これは/head"],
    ])("opens %s", async (_name, message) => {
        await mount();
        await type(message);
        expect(menuItems().length).toBeGreaterThan(0);
    });

    it.each(["and/", "example.com/", "https:/", "v1.2/"])(
        "stays shut inside a word or an address: %s",
        async (message) => {
            await mount();
            await type(message);
            expect(menu()).toBeNull();
        }
    );

    it("leaves a document's menu as it was: a note has no send keys", async () => {
        await mount("document");
        await type("and/head");
        expect(menuItems().length).toBeGreaterThan(0);
    });

    it("Enter and Ctrl+Enter still pick the highlighted item when the menu lists some", async () => {
        await mount();
        await type("note /head");
        expect(menuItems().length).toBeGreaterThan(0);

        await press({ ctrlKey: true });

        expect(submit).not.toHaveBeenCalled();
        await menuCloses();
    });

    it("plain Enter with nothing listed sends nothing", async () => {
        await mount();
        await type("see /zq");

        await press({});

        expect(submit).not.toHaveBeenCalled();
    });
});

it("the menu a button opens is not held back by the text before the cursor", async () => {
    await mount();
    await type("word");
    await act(async () => {
        editor.getExtension(SuggestionMenu).openSuggestionMenu("/");
    });
    await settle();
    expect(menuItems().length).toBeGreaterThan(0);
});
