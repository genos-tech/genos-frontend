/**
 * The "/" menu of the /v3-chat box opens at the start of a line and after a space, and stays shut
 * inside a word (MIP-3838). The real composer, typed into as ProseMirror reports typing.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act } from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { MessageComposerV3 } from "../features/channel/components/MessageComposerV3";

const captured = vi.hoisted(() => ({ editor: null as any }));
vi.mock("../components/editors/genos/useGenosEditor", async (orig) => {
    const actual = await orig<typeof import("../components/editors/genos/useGenosEditor")>();
    return {
        ...actual,
        useGenosEditor: (options: Parameters<typeof actual.useGenosEditor>[0]) => {
            captured.editor = actual.useGenosEditor(options);
            return captured.editor;
        },
    };
});
vi.mock("../db/config/schema", () => ({
    initDB: vi.fn().mockRejectedValue(new Error("IDB stubbed off in tests")),
}));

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

beforeEach(() => {
    localStorage.clear();
});
afterEach(() => cleanup());

const settle = () => act(async () => new Promise((r) => setTimeout(r, 20)));

const mount = async () => {
    render(<MessageComposerV3 channelId="c-1" currentUserId="u-1" />);
    await settle();
    await act(async () => {
        captured.editor.focus();
    });
};

const type = async (text: string) => {
    for (const ch of text) {
        await act(async () => {
            const view = captured.editor.prosemirrorView;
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

const menus = () => document.querySelectorAll(".bn-suggestion-menu");

describe('the "/" menu of the /v3-chat box', { timeout: 60_000 }, () => {
    it.each(["and/head", "10/head"])("stays shut inside a word: %s", async (message) => {
        await mount();
        await type(message);
        expect(menus()).toHaveLength(0);
    });

    it.each([
        ["at the start of a line", "/head"],
        ["after a space", "see /head"],
        ["after Japanese text, which has no spaces", "これは/head"],
    ])("opens once %s, listing the blocks", async (_name, message) => {
        await mount();
        await type(message);
        await waitFor(() => expect(menus()).toHaveLength(1), { timeout: 15_000 });
        await waitFor(() => expect(menus()[0].textContent).toContain("Heading"), {
            timeout: 15_000,
        });
    });
});
