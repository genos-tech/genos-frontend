// MIP-4138: the app sees no mouse or wheel inside an HTML note's frame. The page's first script says
// that somebody is here; the viewer believes it only from its own frame and with its nonce.
import { CssVarsProvider } from "@mui/joy/styles";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HtmlNoteView } from "../features/notes/common/components/HtmlNoteView";
import { HTML_NOTE_HERE_KEY, HTML_NOTE_SANDBOX } from "../features/notes/common/utils/htmlNote";
import { SOMEBODY_HERE_EVENT } from "../services/notifications/windowInUse";

const load = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("../features/notes/common/services/loadHtmlNote", () => ({
    loadHtmlNoteFrame: (...args: unknown[]) => load.fn(...args),
}));

const NONCE = "0123abcd0123abcd0123abcd0123abcd";
const here = vi.fn();

const show = async () => {
    load.fn.mockResolvedValue({
        url: "https://api.example.test/h/tok-1",
        nonce: NONCE,
        rev: 1,
        size: 100,
        warnings: [],
        savedAt: "",
        links: false,
    });
    render(
        <CssVarsProvider>
            <HtmlNoteView accessToken="tok" noteId={7} noteType={1} title="Board" isActive />
        </CssVarsProvider>
    );
    await act(async () => void (await Promise.resolve()));
    return document.querySelector("iframe") as HTMLIFrameElement;
};

const post = (source: MessageEventSource | null, data: unknown) =>
    act(() => {
        window.dispatchEvent(new MessageEvent("message", { data, source }));
    });

beforeEach(() => window.addEventListener(SOMEBODY_HERE_EVENT, here));
afterEach(() => {
    window.removeEventListener(SOMEBODY_HERE_EVENT, here);
    here.mockClear();
    cleanup();
});

describe("somebody moves over an HTML note", () => {
    it("is passed on to the app", async () => {
        const el = await show();
        post(el.contentWindow, { [HTML_NOTE_HERE_KEY]: 1, nonce: NONCE });
        expect(here).toHaveBeenCalledTimes(1);
    });

    it("is ignored without the nonce or from another window", async () => {
        const el = await show();
        post(el.contentWindow, { [HTML_NOTE_HERE_KEY]: 1 });
        post(el.contentWindow, { [HTML_NOTE_HERE_KEY]: 1, nonce: "guess" });
        post(window, { [HTML_NOTE_HERE_KEY]: 1, nonce: NONCE });
        expect(here).not.toHaveBeenCalled();
    });

    it("needs nothing more of the frame than scripts", async () => {
        const el = await show();
        expect(el.getAttribute("sandbox")).toBe(HTML_NOTE_SANDBOX);
        expect(HTML_NOTE_SANDBOX).toBe("allow-scripts");
    });
});
