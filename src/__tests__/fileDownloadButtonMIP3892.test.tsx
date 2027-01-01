/**
 * The download button of a file block saves the file, in every editor that has it (MIP-3892).
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BlockNoteEditor } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { CssVarsProvider } from "@mui/joy/styles";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GenosSelectionToolbar } from "../components/editors/genos/GenosSelectionToolbar";
import { GenosChatToolbar, GenosDocumentToolbar } from "../components/editors/genos/GenosToolbars";
import { downloadFile } from "../utils/downloadUtils";

const SVG = "https://api.test/media/chats/1/drawing.svg";

let opened: ReturnType<typeof vi.spyOn>;
let clicked: { href: string; download: string }[] = [];

beforeEach(() => {
    clicked = [];
    opened = vi.spyOn(window, "open").mockReturnValue(null);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
        this: HTMLAnchorElement
    ) {
        clicked.push({ href: this.href, download: this.download });
    });
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } }))
    );
    URL.createObjectURL = vi.fn(() => "blob:http://localhost/saved");
    URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const TOOLBARS = {
    "chat boxes": (editor: BlockNoteEditor) => (
        <GenosChatToolbar editor={editor} isMobile={false} setShowEmojiPicker={() => {}} />
    ),
    documents: (editor: BlockNoteEditor) => (
        <GenosDocumentToolbar editor={editor} setShowGifPicker={() => {}} />
    ),
    "BlockNote's own set": () => <GenosSelectionToolbar />,
};

describe.each(Object.entries(TOOLBARS))("the toolbar of %s", (_, toolbar) => {
    it.each(["image", "file"] as const)("saves a %s block's file", async (type) => {
        const editor = BlockNoteEditor.create();
        const view = (
            <CssVarsProvider>
                <BlockNoteView editor={editor} formattingToolbar={false} sideMenu={false}>
                    {toolbar(editor as BlockNoteEditor)}
                </BlockNoteView>
            </CssVarsProvider>
        );
        const { rerender } = render(view);
        editor.replaceBlocks(editor.document, [
            { id: "pic", type, props: { url: SVG, name: "drawing.svg" } },
            { id: "after", type: "paragraph" },
        ]);
        editor.setTextCursorPosition("pic");
        rerender(view);

        fireEvent.click(await screen.findByRole("button", { name: `Download ${type}` }));

        await waitFor(() =>
            expect(clicked).toEqual([
                { href: "blob:http://localhost/saved", download: "drawing.svg" },
            ])
        );
        expect(opened).not.toHaveBeenCalled();
    });
});

describe("a file that cannot be fetched", () => {
    beforeEach(() => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("refused")));
    });

    it("is handed to the browser as a download", async () => {
        await downloadFile(SVG, "drawing.svg");

        expect(clicked).toEqual([{ href: SVG, download: "drawing.svg" }]);
    });

    it.each(["javascript:void 0", "data:text/html,hello", "vbscript:x"])(
        "is followed only to an ordinary file address, not %s",
        async (address) => {
            await downloadFile(address, "a.svg");

            expect(clicked).toEqual([]);
        }
    );
});

describe("the editors", () => {
    const sources = (dir: string): string[] =>
        readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
            const path = join(dir, entry.name);
            if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sources(path);
            return /\.tsx?$/.test(entry.name) ? [path] : [];
        });

    it("take the download button from Genos", () => {
        const others = sources(join(__dirname, "..")).filter((path) => {
            const code = readFileSync(path, "utf8");
            return (
                /import\s*\{[^}]*\bFileDownloadButton\b[^}]*\}\s*from\s*"@blocknote\/react"/.test(
                    code
                ) || /\sformattingToolbar=\{true\}/.test(code)
            );
        });

        expect(others).toEqual([]);
    });
});
