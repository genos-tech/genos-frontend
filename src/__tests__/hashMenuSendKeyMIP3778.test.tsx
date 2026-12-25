/**
 * The "#" and "@" menus in a box that sends (MIP-3778).
 *
 * A menu that lists something takes Enter and Cmd/Ctrl+Enter: "see PR#12" picked a task whose
 * number holds "12", and "write to bob@example.com" picked a member whose address holds
 * "example.com", instead of being sent.
 *
 * The real editor, menus and composer hook, typed into as ProseMirror reports typing.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act } from "react";
import { BlockNoteSchema, defaultInlineContentSpecs } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { useChatComposer } from "../components/editors/composer/useChatComposer";
import { SlashPreset } from "../components/editors/genos/genosSlashItems";
import { GenosSuggestionMenus } from "../components/editors/genos/GenosSuggestionMenus";
import { CreateHashTaskSpec } from "../components/editors/HashMention";
import { HashMentionData, HashMentionDataProvider } from "../context/HashMentionDataContext";

vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));
vi.mock("../context/authState", () => ({ useOptionalAccessToken: () => "tok" }));
// The member row's picture needs the app's avatar store.
vi.mock("../components/ui/avatars/UserAvatar", () => ({ UserAvatar: () => null }));

const submit = vi.fn();
let editor: any;

const hashData: HashMentionData = {
    tasks: [
        {
            id: "7",
            projectId: 1,
            displayId: "MIP-12",
            title: "Fix login",
        } as unknown as HashMentionData["tasks"][number],
    ],
    notes: [],
    chats: [],
    allChats: [],
    projects: [],
    todoGroups: [],
    myself: null,
    refresh: () => {},
};

const ann = {
    userId: "ann",
    userName: "Ann",
    userEmail: "ann@example.com",
} as any;

const schema = BlockNoteSchema.create({
    inlineContentSpecs: { ...defaultInlineContentSpecs, hashTask: CreateHashTaskSpec() },
}) as any;

const Composer = ({ preset }: { preset: SlashPreset }) => {
    const composer = useChatComposer({
        schema,
        dictionary: undefined as any,
        submit,
    });
    editor = composer.editor;
    return (
        <HashMentionDataProvider value={hashData}>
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
                        teamMembers: [ann],
                        myselfUserId: "me",
                        mentionGroups: [],
                    })}
                />
            </BlockNoteView>
        </HashMentionDataProvider>
    );
};

beforeAll(() => {
    const orig = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
        const rect = orig.call(this);
        (rect as unknown as { toJSON: () => unknown }).toJSON = () => rect;
        return rect;
    };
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
const lists = (text: string) => waitFor(() => expect(menuItems().join(" ")).toContain(text));
const sentText = () => submit.mock.calls[0]?.[0][0].content[0].text;

beforeEach(() => {
    localStorage.clear();
    submit.mockReset();
});
afterEach(() => cleanup());

describe.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
])("%s+Enter in a message box (MIP-3778)", (_name, chord) => {
    it.each(["see PR#12", "write to bob@example.com"])("sends as typed: %s", async (message) => {
        await mount();
        await type(message);

        await press(chord);

        expect(submit).toHaveBeenCalledTimes(1);
        expect(sentText()).toBe(message);
    });
});

describe.each(["chat", "message"] as const)("the %s box's menus (MIP-3778)", (preset) => {
    it.each(["PR#12", "(#12", "bob@example", "and/head"])(
        "stay shut inside a word: %s",
        async (message) => {
            await mount(preset);
            await type(message);
            expect(menu()).toBeNull();
        }
    );

    it.each([
        ["at the start of a line", ""],
        ["after a space", "see "],
        ["after Japanese text, which has no spaces", "これは"],
    ])("open %s", async (_name, before) => {
        for (const [typed, listed] of [
            ["#12", "MIP-12"],
            ["@ann", "Ann"],
        ]) {
            await mount(preset);
            await type(before + typed);
            await lists(listed);
            cleanup();
        }
    });
});

describe.each(["document", "todo"] as const)("a %s's menus stay as they were", (preset) => {
    it.each([
        ["PR#12", "MIP-12"],
        ["bob@example", "Ann"],
    ])("open inside a word: %s", async (message, listed) => {
        await mount(preset);
        await type(message);
        await lists(listed);
    });
});
