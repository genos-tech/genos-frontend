/**
 * MIP-3039: a "Copy code" button on every code block.
 *
 * Real editors mounted in jsdom, on every surface (`GENOS_SURFACES`), editable and read-only.
 * The button is part of the node view only: the document it sits in must not change when it is
 * pressed, and HTML / markdown export must not carry it.
 *
 * jsdom has no layout and no `:hover`, so where the button sits and when it shows is CSS and
 * is checked in a real browser, not here.
 */
import { en } from "@blocknote/core/locales";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
    createGenosSchema,
    createLegacyMentionSpecs,
    type GenosMentionContext,
} from "../components/editors/genos/genosSchema";
import {
    GENOS_SURFACES,
    useGenosEditor,
    type GenosSurface,
} from "../components/editors/genos/useGenosEditor";
import {
    CODE_COPY_RESET_MS,
    getCodeCopyStrings,
} from "../components/editors/sub/codeBlockCopyButton";

const ctx: GenosMentionContext = {
    teamMemberProfiles: {},
    socket: null,
    myself: {} as never,
    setMyself: () => {},
    useUISM: {} as never,
    useCM: {} as never,
};
const code = (text: string, language = "text") => ({
    type: "codeBlock",
    props: { language },
    content: text,
});
const paragraph = (text: string) => ({ type: "paragraph", content: text });

const JAPANESE = { copy: "コードをコピー", copied: "コピーしました！", copyFailed: "失敗" };

const mount = (surface: GenosSurface, blocks: unknown[], dictionary: object = en) => {
    const { result } = renderHook(() =>
        useGenosEditor({
            surface,
            schema: createGenosSchema(createLegacyMentionSpecs(ctx)),
            dictionary: dictionary as never,
            initialContent: blocks as never,
        })
    );
    const host = document.body.appendChild(document.createElement("div"));
    result.current.mount(host);
    return { editor: result.current, host };
};
const buttons = (host: HTMLElement) => [
    ...host.querySelectorAll<HTMLButtonElement>("button.genos-code-copy-button"),
];

const writeText = vi.fn();
const setClipboard = (clipboard: unknown) =>
    Object.defineProperty(navigator, "clipboard", { value: clipboard, configurable: true });

beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    setClipboard({ writeText });
});
afterEach(() => {
    document.body.innerHTML = "";
    window.getSelection()?.removeAllRanges();
});

describe.each(Object.keys(GENOS_SURFACES) as GenosSurface[])("the %s editor", (surface) => {
    it("puts one Copy code button on each code block and none anywhere else", () => {
        const { host } = mount(surface, [
            paragraph("prose"),
            code("a = 1"),
            code("b = 2", "python"),
        ]);
        expect(buttons(host)).toHaveLength(2);
        // Inside the code blocks' own node views, not loose in the page.
        for (const b of buttons(host)) {
            expect(b.closest('[data-content-type="codeBlock"]')).not.toBeNull();
        }
        expect(host.querySelector('[data-content-type="paragraph"] button')).toBeNull();
    });

    it("copies the text of ITS block, and the text it has now rather than when it was drawn", async () => {
        const { editor, host } = mount(surface, [code("first"), code("second")]);
        const second = editor.document[1];
        editor.updateBlock(second, { content: "second, edited" });

        buttons(host)[1].click();
        await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
        expect(writeText).toHaveBeenCalledWith("second, edited");

        buttons(host)[0].click();
        await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
        expect(writeText).toHaveBeenLastCalledWith("first");
    });

    it("keeps the line breaks of a multi-line block", async () => {
        const { host } = mount(surface, [code("line 1\nline 2\n  indented")]);
        buttons(host)[0].click();
        await waitFor(() => expect(writeText).toHaveBeenCalled());
        expect(writeText).toHaveBeenCalledWith("line 1\nline 2\n  indented");
    });

    it("leaves the document alone when pressed", async () => {
        const { editor, host } = mount(surface, [paragraph("keep"), code("x = 1")]);
        const before = JSON.stringify(editor.document);
        buttons(host)[0].click();
        await waitFor(() => expect(writeText).toHaveBeenCalled());
        expect(JSON.stringify(editor.document)).toBe(before);
    });

    it("does not take focus from the editor: a mouse press is cancelled", () => {
        const { host } = mount(surface, [code("x")]);
        const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
        buttons(host)[0].dispatchEvent(press);
        expect(press.defaultPrevented).toBe(true);
    });
});

describe("a read-only editor", () => {
    it("still shows the button, and it still copies", async () => {
        const { editor, host } = mount("preview", [code("read me")]);
        editor.isEditable = false;
        expect(buttons(host)).toHaveLength(1);
        buttons(host)[0].click();
        await waitFor(() => expect(writeText).toHaveBeenCalledWith("read me"));
    });
});

describe("the feedback", () => {
    it("is the SAME button after a press: ProseMirror does not rebuild the block over it", async () => {
        // Setting the Copied state changes the DOM inside the node view; unless the view says
        // that change is its own, ProseMirror redraws the block and the new button is idle.
        const { host } = mount("composer", [code("x")]);
        const button = buttons(host)[0];
        button.click();
        await waitFor(() => expect(button.dataset.state).toBe("copied"));
        expect(button.isConnected).toBe(true);
        expect(buttons(host)[0]).toBe(button);
        expect(host.querySelectorAll(".genos-code-copy")).toHaveLength(1);
    });

    it("says Copied for a moment, then goes back", async () => {
        const { host } = mount("composer", [code("x")]);
        const button = buttons(host)[0];
        expect(button.dataset.state).toBeUndefined();
        button.click();
        await waitFor(() => expect(button.dataset.state).toBe("copied"));
        expect(host.querySelector(".genos-code-copy-status")?.textContent).toBe("Copied!");
        await waitFor(() => expect(button.dataset.state).toBe("idle"), {
            timeout: CODE_COPY_RESET_MS + 1500,
        });
        expect(host.querySelector(".genos-code-copy-status")?.textContent).toBe("");
    });

    it("when the clipboard refuses, selects the code and says so", async () => {
        writeText.mockRejectedValue(new Error("denied"));
        const { host } = mount("composer", [code("select me")]);
        const button = buttons(host)[0];
        button.click();
        await waitFor(() => expect(button.dataset.state).toBe("failed"));
        expect(window.getSelection()?.toString()).toBe("select me");
        expect(host.querySelector(".genos-code-copy-status")?.textContent).not.toBe("");
    });

    it("when there is no clipboard at all (plain http), the same", async () => {
        setClipboard(undefined);
        const { host } = mount("composer", [code("select me")]);
        const button = buttons(host)[0];
        button.click();
        await waitFor(() => expect(button.dataset.state).toBe("failed"));
        expect(window.getSelection()?.toString()).toBe("select me");
    });
});

describe("the words", () => {
    it("are English when the editor's dictionary has none", () => {
        const { host } = mount("composer", [code("x")]);
        expect(buttons(host)[0].getAttribute("aria-label")).toBe("Copy code");
        expect(getCodeCopyStrings({ dictionary: undefined }).copy).toBe("Copy code");
    });

    it("come from the dictionary (the app's language) when it has them", async () => {
        const { host } = mount("composer", [code("x")], { ...en, genosCodeBlock: JAPANESE });
        const button = buttons(host)[0];
        expect(button.getAttribute("aria-label")).toBe("コードをコピー");
        expect(button.title).toBe("コードをコピー");
        button.click();
        await waitFor(() => expect(button.dataset.state).toBe("copied"));
        expect(button.title).toBe("コピーしました！");
    });

    it("a partly filled dictionary falls back word by word", () => {
        expect(getCodeCopyStrings({ dictionary: { genosCodeBlock: { copy: "X" } } })).toEqual({
            copy: "X",
            copied: "Copied!",
            copyFailed: expect.any(String),
        });
    });
});

describe("export", () => {
    it("never carries the button: HTML and markdown are of the content only", async () => {
        const { editor, host } = mount("composer", [code("a = 1", "python")]);
        expect(buttons(host)).toHaveLength(1);
        const html = editor.blocksToHTMLLossy(editor.document);
        const markdown = await editor.blocksToMarkdownLossy(editor.document);
        expect(html).toContain("a = 1");
        expect(html).not.toMatch(/genos-code-copy|<button/);
        expect(markdown).toContain("a = 1");
        expect(markdown).not.toMatch(/genos-code-copy|Copy code/);
    });
});
